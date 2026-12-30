// Portable runtime embedded with the user's scene by the offline HTML exporter.
(function runIsland(T, config) {
  const camera = new T.PerspectiveCamera(44, 1, 0.02, 100);
  const renderer = new T.WebGLRenderer({ antialias: true });
  document.body.appendChild(renderer.domElement);
  document.title = config.name;
  const scene = new T.Scene(),
    root = new T.ObjectLoader().parse(config.root);
  scene.background = new T.Color(config.background);
  const sun = new T.DirectionalLight(0xffe1bb, 2.4);
  sun.position.set(3, 8, 4);
  scene.add(root, sun, new T.HemisphereLight(config.zenith, "#fff2db", 1.75));
  const keeper = root.getObjectByName("Keeper") || new T.Group();
  const start = keeper.position.clone(),
    oil = root.children.filter((child) => child.name.startsWith("Lamp oil"));
  const keys = new Set(),
    ground = root.children.filter((child) => ["Landscape", "Jetty"].includes(child.name));
  const ray = new T.Raycaster(),
    down = new T.Vector3(0, -1, 0);
  const status = document.querySelector("b"),
    message = document.querySelector("p");
  let last = performance.now(),
    speed = 0,
    score = 0;
  function resize() {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  }
  function reset() {
    score = 0;
    speed = 0;
    keeper.position.copy(start);
    oil.forEach((item) => {
      item.visible = true;
    });
  }
  window.addEventListener("resize", resize);
  window.addEventListener("keydown", (e) => {
    keys.add(e.code);
    if (e.code === "KeyR") reset();
  });
  window.addEventListener("keyup", (e) => keys.delete(e.code));
  window.addEventListener("blur", () => keys.clear());
  resize();
  root.updateMatrixWorld(true);
  function tick(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const on = (code) => Number(keys.has(code));
    const pos = keeper.position;
    pos.addScaledVector(
      new T.Vector3(
        on("KeyD") + on("ArrowRight") - on("KeyA") - on("ArrowLeft"),
        0,
        on("KeyS") + on("ArrowDown") - on("KeyW") - on("ArrowUp"),
      ).normalize(),
      dt * 1.62,
    );
    ray.set(new T.Vector3(pos.x, 20, pos.z), down);
    const floor = ray.intersectObjects(ground, true)[0]?.point.y ?? -10;
    if (pos.y < floor + 0.05 && keys.has("Space")) speed = 4.73;
    speed -= dt * config.gravity;
    pos.y += speed * dt;
    if (pos.y < floor) {
      pos.y = floor;
      speed = 0;
    }
    if (pos.y < config.fall) {
      pos.copy(start);
      speed = 0;
    }
    for (const item of oil)
      if (item.visible && item.position.distanceTo(pos) < 0.49) {
        score++;
        item.visible = false;
      }
    status.textContent =
      config.name + " · " + config.collectedText + " " + score + " / " + config.goal;
    message.textContent = score >= config.goal ? config.win : config.note;
    camera.position.copy(pos).add(new T.Vector3(0.24, 1.18, 1.79));
    camera.lookAt(pos.x, pos.y + 0.19, pos.z - 0.52);
    renderer.render(scene, camera);
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
})(exports, island);
