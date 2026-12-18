(() => {
  const canvas = document.getElementById("globe");
  const ctx = canvas.getContext("2d");
  const motion = document.getElementById("motion");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const atlas = new Image();
  const turn = 2 * Math.PI;
  const cols = 8;
  const rows = 5;
  const orange = "#fa5019";
  const tilt = 0.24;
  const roll = -0.29;
  const camera = 4.1;
  const limb = camera / Math.sqrt(camera * camera - 1);
  let radius, centerX, centerY;
  let paused = reduced.matches;
  let visible = false;
  let pointerId = null;
  let lastX;
  let spin = 0;
  const introSeconds = 2.4;
  let elapsed = reduced.matches ? introSeconds : 0;
  let lastFrame = 0;
  let frame;

  // Atlas index, latitude, longitude, angular width, height and distance from the center.
  const plates = [
    [1, -0.8, -0.65, 1.02, 0.56, 0.88],
    [2, -0.76, 0.52, 0.95, 0.55, 1.01],
    [13, -0.81, 1.83, 1.18, 0.62, 0.91],
    [14, -0.72, 3.12, 0.86, 0.61, 1],
    [11, -0.78, 4.38, 1.06, 0.53, 0.95],

    [0, -0.15, -0.10, 0.81, 0.58, 0.98],
    [5, -0.10, 0.90, 0.72, 0.50, 0.90],
    [12, -0.11, 1.92, 0.83, 0.58, 1],
    [15, -0.14, 3.02, 0.83, 0.55, 0.92],
    [8, -0.13, 4.05, 0.79, 0.57, 1],
    [4, -0.08, 5.20, 0.74, 0.56, 1.01],

    [6, 0.50, 0.46, 0.76, 0.54, 0.95],
    [3, 0.48, 1.78, 0.96, 0.51, 0.91],
    [10, 0.51, 3.09, 1.01, 0.54, 1],
    [9, 0.55, 4.36, 1.04, 0.48, 0.94],
    [7, 0.54, 5.66, 0.92, 0.48, 1.01],
  ];

  function project(lat, lon, scale = 1) {
    const ring = scale * Math.cos(lat);
    const x = ring * Math.sin(lon);
    const y = scale * Math.sin(lat);
    const z = ring * Math.cos(lon);
    const down = y * Math.cos(tilt) + z * Math.sin(tilt);
    const depth = z * Math.cos(tilt) - y * Math.sin(tilt);
    const zoom = radius * camera / (camera - depth);
    return {
      x: zoom * (x * Math.cos(roll) - down * Math.sin(roll)),
      y: zoom * (x * Math.sin(roll) + down * Math.cos(roll)),
      depth,
    };
  }

  function dot(x, y, size, color) {
    ctx.beginPath();
    ctx.arc(x, y, size, 0, turn);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function grid(angle) {
    const shade = ctx.createRadialGradient(-radius * .36, -radius * .4, 0, 0, 0, radius);
    shade.addColorStop(0, "#f9f9f6");
    shade.addColorStop(1, "#e8e8e2");
    dot(0, 0, radius * limb, shade);

    ctx.beginPath();
    for (let lat = 1; lat < 16; lat++) {
      for (let i = 0; i <= 96; i++) {
        const point = project(turn * (lat / 32 - .25), turn * i / 96);
        if (i === 0) ctx.moveTo(point.x, point.y);
        else ctx.lineTo(point.x, point.y);
      }
    }
    for (let lon = 0; lon < 28; lon++) {
      for (let i = 0; i <= 48; i++) {
        const point = project(turn * (i / 96 - .25), turn * lon / 28 + angle);
        if (i === 0) ctx.moveTo(point.x, point.y);
        else ctx.lineTo(point.x, point.y);
      }
    }
    ctx.strokeStyle = "#a3a59d90";
    ctx.lineWidth = .78;
    ctx.stroke();
  }

  // Project a small patch of the texture. Overlap edges to avoid hairline gaps.
  function triangle(image, a, b, c, col, row, direction) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const ex = c.x - a.x;
    const ey = c.y - a.y;
    if (dx * ey - dy * ex <= 0) return;
    const padX = 0.6 / Math.max(1, Math.hypot(dx, dy));
    const padY = 0.6 / Math.max(1, Math.hypot(ex, ey));
    ctx.save();
    ctx.transform(dx, dy, ex, ey, a.x, a.y);
    ctx.beginPath();
    ctx.moveTo(-padX, -padY);
    ctx.lineTo(1 + 2 * padX, -padY);
    ctx.lineTo(-padX, 1 + 2 * padY);
    ctx.closePath();
    ctx.clip();
    ctx.scale(direction, direction);
    ctx.drawImage(image, -col, -row, cols, rows);
    ctx.restore();
  }

  function drawPlate({ image, lat, lon, width, height, scale }, angle) {
    let previous;
    for (let j = 0; j <= rows; j++) {
      const line = [];
      for (let i = 0; i <= cols; i++) {
        const latitude = lat + (j / rows - .5) * height;
        const longitude = lon + angle + (i / cols - .5) * width;
        line.push(project(latitude, longitude, scale));
        if (i === 0 || j === 0) continue;
        triangle(image, previous[i - 1], previous[i], line[i - 1], i - 1, j - 1, 1);
        triangle(image, line[i], line[i - 1], previous[i], i, j, -1);
      }
      previous = line;
    }
  }

  function orbit(front, angle) {
    ctx.save();
    ctx.rotate(-.41);
    const wide = radius * 1.37;
    const narrow = radius * .33;
    ctx.beginPath();
    ctx.ellipse(0, 0, wide, narrow, 0, front ? 0 : Math.PI, front ? Math.PI : turn);
    ctx.strokeStyle = "#4d4d46";
    ctx.lineWidth = .95;
    ctx.stroke();
    for (const phase of [angle, angle + Math.PI]) {
      if ((Math.sin(phase) > 0) === front) {
        dot(wide * Math.cos(phase), narrow * Math.sin(phase), radius * .027, orange);
      }
    }
    ctx.restore();
  }

  function render() {
    const intro = Math.min(elapsed / introSeconds, 1);
    const angle = spin - .60 * (1 - intro) ** 3;
    ctx.clearRect(-centerX, -centerY, 2 * centerX, 2 * centerY);
    ctx.beginPath();
    ctx.arc(0, 0, radius * 1.092, 0, turn);
    ctx.setLineDash([2, 5]);
    ctx.strokeStyle = "#8f918d";
    ctx.lineWidth = .8;
    ctx.stroke();
    ctx.setLineDash([]);
    orbit(false, angle * .75 + .32);
    grid(angle * .67);
    for (const plate of gallery) {
      plate.position = project(plate.lat, plate.lon + angle, plate.scale);
    }
    ctx.beginPath();
    for (const [a, b] of edges) {
      ctx.moveTo(a.position.x, a.position.y);
      ctx.lineTo(b.position.x, b.position.y);
    }
    ctx.lineWidth = .75;
    ctx.strokeStyle = "#3d3d38bc";
    ctx.stroke();
    for (const { position, index } of gallery) {
      if (index % 3 === 0) dot(position.x, position.y, radius * .016, orange);
      else dot(position.x, position.y, radius * .009, "#22221f");
    }
    gallery.sort((a, b) => a.position.depth - b.position.depth);
    for (const plate of gallery) {
      if (plate.position.depth > -.55) drawPlate(plate, angle);
    }
    orbit(true, angle * .75 + .32);
  }

  function animate(now) {
    if (now - lastFrame >= 1000 / 32) {
      const delta = Math.min((now - lastFrame) / 1000, .08);
      lastFrame = now;
      elapsed += delta;
      spin += delta * .083;
      render();
    }
    frame = requestAnimationFrame(animate);
  }

  function syncMotion() {
    cancelAnimationFrame(frame);
    motion.classList.toggle("paused", paused);
    motion.setAttribute("aria-label", paused ? "Play rotation" : "Pause rotation");
    if (visible && !paused && pointerId === null && !document.hidden) {
      lastFrame = performance.now();
      frame = requestAnimationFrame(animate);
    }
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio, 2);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    centerX = rect.width / 2;
    centerY = rect.height / 2;
    radius = Math.min(centerX * .76, centerY * .89);
    ctx.setTransform(dpr, 0, 0, dpr, centerX * dpr, centerY * dpr);
    render();
  }

  motion.addEventListener("click", () => {
    paused = !paused;
    syncMotion();
  });
  reduced.addEventListener("change", () => {
    paused = reduced.matches;
    syncMotion();
  });
  document.addEventListener("visibilitychange", syncMotion);

  canvas.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0) return;
    pointerId = event.pointerId;
    lastX = event.clientX;
    canvas.setPointerCapture(event.pointerId);
    syncMotion();
  });
  canvas.addEventListener("pointermove", event => {
    if (pointerId !== event.pointerId) return;
    spin += (event.clientX - lastX) / radius;
    lastX = event.clientX;
    render();
  });
  canvas.addEventListener("lostpointercapture", () => {
    pointerId = null;
    syncMotion();
  });
  canvas.addEventListener("keydown", event => {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      spin += event.key === "ArrowLeft" ? -.25 : .25;
      render();
    }
  });

  const gallery = [];
  const edges = [];
  atlas.onload = () => {
    for (const [index, lat, lon, width, height, scale] of plates) {
      const image = document.createElement("canvas");
      image.width = atlas.width / 4;
      image.height = atlas.height / 4;
      const tile = image.getContext("2d");
      tile.filter = "grayscale(79%) contrast(.97) brightness(.96)";
      tile.drawImage(atlas, -(index % 4) * image.width, -Math.floor(index / 4) * image.height);
      tile.strokeStyle = "#33322755";
      tile.lineWidth = 2;
      tile.strokeRect(0, 0, image.width, image.height);
      const plate = { index, image, lat, lon, width, height, scale };
      // Join neighboring plates once so the network keeps its shape during rotation.
      for (const other of gallery) {
        const separation = Math.sin(lat) * Math.sin(other.lat)
          + Math.cos(lat) * Math.cos(other.lat) * Math.cos(lon - other.lon);
        if (separation > .4) edges.push([plate, other]);
      }
      gallery.push(plate);
    }
    resize();
  };
  atlas.src = "assets/atlas.webp";
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    syncMotion();
  }).observe(canvas);
})();
