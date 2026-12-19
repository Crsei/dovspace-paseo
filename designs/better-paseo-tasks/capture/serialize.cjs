"use strict";

// Every dependency of this function is a browser global or defined inside it so
// the caller can pass the exported function directly to page.evaluate().
// Keep the style and SVG allowlists in the single browser-serializable routine.
// eslint-disable-next-line complexity
module.exports = function serializeViewport(options = {}) {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const viewport = { left: 0, top: 0, right: width, bottom: height };
  const diagnostics = {
    width,
    height,
    devicePixelRatio: window.devicePixelRatio,
    pageScroll: [window.scrollX, window.scrollY],
    elements: 0,
    boxes: 0,
    textRuns: 0,
    svg: 0,
    bitmaps: 0,
    fonts: 0,
    clippedContainers: 0,
    scrolledContainers: 0,
    redactedControls: 0,
    excludedOverlays: 0,
    droppedImages: 0,
    skippedEmbeds: 0,
    approximatedTransforms: 0,
    unsupportedPseudos: 0,
  };
  const esc = (s) =>
    String(s).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const px = (n) => `${Math.round(n * 1000) / 1000}px`;
  const num = (s) => parseFloat(s) || 0;
  const css = (s) =>
    s &&
    // eslint-disable-next-line no-control-regex -- C0 characters are not allowed in frozen CSS.
    !/[;{}<>\x00-\x1f\\]/.test(s) &&
    !/\b(?:url|image-set|image|cross-fade|element|paint|attr|var|expression|src)\s*\(/i.test(s)
      ? s
      : "";
  const visibleColor = (s) => s && s !== "transparent" && !/(?:,\s*0|\/\s*0%?)\s*\)$/.test(s);
  const present = (s) => s && !["none", "normal", "auto"].includes(s);
  const overlaps = (a, b, pad = 0) =>
    a.right + pad > b.left &&
    a.left - pad < b.right &&
    a.bottom + pad > b.top &&
    a.top - pad < b.bottom;
  const intersection = (a, b) => ({
    left: Math.max(a.left, b.left),
    top: Math.max(a.top, b.top),
    right: Math.min(a.right, b.right),
    bottom: Math.min(a.bottom, b.bottom),
  });
  const hasArea = (r) => r.right > r.left && r.bottom > r.top;
  const attr = (key, val) => (val ? ` ${key}="${esc(val)}"` : "");
  const cssRule = (key, val) => (val ? `${key}:${val};` : "");
  const styleAttr = (val) => attr("style", val);
  const classAttr = (name) => ` class="psc-${name}"`;
  const pick = (c, props) =>
    props.map((key) => cssRule(key, css(c.getPropertyValue(key)))).join("");
  const position = (r) =>
    `left:${px(r.left)};top:${px(r.top)};width:${px(r.width)};height:${px(r.height)};`;
  const identity = [1, 0, 0, 1];
  const range = document.createRange();
  const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
  const allowedRoles = new Set(
    (
      "alert alertdialog article banner button cell checkbox columnheader combobox " +
      "complementary contentinfo dialog feed figure form grid gridcell group heading img link list listbox " +
      "listitem log main menu menubar menuitem menuitemcheckbox menuitemradio navigation note option " +
      "progressbar radio radiogroup region row rowgroup rowheader scrollbar search searchbox separator " +
      "slider spinbutton status switch tab table tablist tabpanel textbox timer toolbar tooltip tree treegrid treeitem"
    ).split(" "),
  );
  const hitRoles = new Set(
    (
      "button checkbox combobox link menuitem menuitemcheckbox menuitemradio option radio " +
      "scrollbar searchbox slider spinbutton switch tab textbox treeitem"
    ).split(" "),
  );
  const omitted = new Set([
    "script",
    "style",
    "link",
    "meta",
    "base",
    "template",
    "noscript",
    "param",
    "source",
    "track",
  ]);
  const embeds = new Set([
    "iframe",
    "frame",
    "object",
    "embed",
    "video",
    "audio",
    "portal",
    "webview",
  ]);
  const controls = new Set(["input", "textarea", "select"]);
  const borders = ["top", "right", "bottom", "left"].flatMap((side) =>
    ["width", "style", "color"].map((part) => `border-${side}-${part}`),
  );
  const radii = ["top-left", "top-right", "bottom-right", "bottom-left"].map(
    (part) => `border-${part}-radius`,
  );
  const typography = (
    "color font-family font-size font-weight font-style font-stretch font-variant " +
    "font-kerning font-feature-settings font-variation-settings font-optical-sizing font-synthesis " +
    "letter-spacing word-spacing text-transform direction unicode-bidi writing-mode text-orientation " +
    "text-shadow text-rendering -webkit-font-smoothing -webkit-text-fill-color -webkit-text-stroke-width " +
    "-webkit-text-stroke-color"
  ).split(" ");
  const decoration = [
    "text-decoration-line",
    "text-decoration-color",
    "text-decoration-style",
    "text-decoration-thickness",
    "text-underline-offset",
  ];
  const boxProperties = [
    "background-color",
    "background-repeat",
    "background-position",
    "background-size",
    "background-origin",
    "background-clip",
    "background-blend-mode",
    "box-shadow",
    "outline-color",
    "outline-width",
    "outline-style",
    "outline-offset",
    "padding-top",
    "padding-right",
    "padding-bottom",
    "padding-left",
    "backdrop-filter",
    ...borders,
    ...radii,
  ];
  const defaultExclude =
    "[data-capture-ignore],[data-doop-detector],[data-doop-overlay],[data-paseo-detector]," +
    "[data-react-devtools-portal],#react-devtools-portal,#doop-detector,#doop-detector-overlay,expo-dev-menu";
  const extraExcludes = [];
  for (const selector of Array.isArray(options.exclude) ? options.exclude : []) {
    if (typeof selector !== "string") continue;
    try {
      document.documentElement.matches(selector);
      extraExcludes.push(selector);
    } catch {
      /* invalid selector */
    }
  }

  function backgroundImage(value) {
    if (!present(value) || value.length > 1_500_000) return "";
    const layers = [];
    let start = 0,
      depth = 0;
    for (let i = 0; i < value.length; i++) {
      const ch = value[i];
      if (ch === "(") depth++;
      else if (ch === ")") depth--;
      else if (ch === "," && depth === 0) {
        layers.push(value.slice(start, i).trim());
        start = i + 1;
      }
      if (depth < 0) return "";
    }
    if (depth !== 0) return "";
    layers.push(value.slice(start).trim());
    return layers.every(
      (s) =>
        s === "none" ||
        (/^(?:repeating-)?(?:linear|radial|conic)-gradient\(/i.test(s) && css(s)) ||
        /^url\((?:"data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/=]+"|data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/=]+)\)$/i.test(
          s,
        ),
    )
      ? layers.join(",")
      : "";
  }

  function roleAndTestId(el, tag, c) {
    const rawRole = el.getAttribute("role");
    const inputRole =
      tag === "input"
        ? {
            checkbox: "checkbox",
            radio: "radio",
            range: "slider",
            search: "searchbox",
            number: "spinbutton",
            button: "button",
            submit: "button",
            reset: "button",
          }[el.type] || "textbox"
        : "";
    const role =
      (rawRole || "").split(/\s+/).find((v) => allowedRoles.has(v)) ||
      {
        a: el.hasAttribute("href") ? "link" : "",
        button: "button",
        input: inputRole,
        textarea: "textbox",
        select: "combobox",
        nav: "navigation",
        main: "main",
        aside: "complementary",
        header: "banner",
        footer: "contentinfo",
        article: "article",
        h1: "heading",
        h2: "heading",
        h3: "heading",
        h4: "heading",
        h5: "heading",
        h6: "heading",
      }[tag];
    const rawId = el.getAttribute("data-testid");
    const testId =
      rawId && /^[A-Za-z][A-Za-z0-9_.:-]{0,119}$/.test(rawId) && !/\.{2}|[\da-f]{28,}/i.test(rawId)
        ? rawId
        : "";
    const hit = hitRoles.has(role) || (!!testId && (el.tabIndex >= 0 || c.cursor === "pointer"));
    return {
      attrs:
        attr("role", role) + attr("data-testid", testId) + (hit ? ' data-capture-hit="true"' : ""),
      hit,
    };
  }

  function basisOf(c, parent) {
    let a = 1,
      b = 0,
      d = 0,
      e = 1;
    if (present(c.transform)) {
      const m = new DOMMatrixReadOnly(c.transform);
      a = m.a;
      b = m.b;
      d = m.c;
      e = m.d;
      if (!m.is2D) diagnostics.approximatedTransforms++;
    }
    const multiplier = (s) => num(s) / (s.endsWith("%") ? 100 : 1);
    const zoom = c.zoom ? multiplier(c.zoom) || 1 : 1;
    const [sx = 1, sy = sx] = present(c.scale) ? c.scale.split(/\s+/).map(multiplier) : [];
    const rotate = /^([-\d.]+)deg$/.exec(c.rotate);
    const radians = rotate ? (Number(rotate[1]) * Math.PI) / 180 : 0;
    const cos = Math.cos(radians),
      sin = Math.sin(radians);
    const x = (a * cos - b * sin) * sx * zoom,
      y = (a * sin + b * cos) * sx * zoom;
    const z = (d * cos - e * sin) * sy * zoom,
      w = (d * sin + e * cos) * sy * zoom;
    return [
      parent[0] * x + parent[2] * y,
      parent[1] * x + parent[3] * y,
      parent[0] * z + parent[2] * w,
      parent[1] * z + parent[3] * w,
    ];
  }

  function geometry(r, basis, c) {
    const [a, b, d, e] = basis;
    if (a === 1 && b === 0 && d === 0 && e === 1) return position(r);
    if ((!a && !b) || (!d && !e)) return position(r);
    let w, h;
    if (Math.abs(b) + Math.abs(d) < 0.000001) {
      w = r.width / Math.abs(a);
      h = r.height / Math.abs(e);
    } else {
      const det = Math.abs(a * e) - Math.abs(b * d);
      if (Math.abs(det) > 0.01) {
        w = (r.width * Math.abs(e) - r.height * Math.abs(d)) / det;
        h = (r.height * Math.abs(a) - r.width * Math.abs(b)) / det;
      }
      w = w > 0 ? w : num(c.width) || r.width;
      h = h > 0 ? h : num(c.height) || r.height;
    }
    const x = r.left - Math.min(0, a * w) - Math.min(0, d * h);
    const y = r.top - Math.min(0, b * w) - Math.min(0, e * h);
    return (
      position({ left: x, top: y, width: w, height: h }) +
      `transform-origin:0 0;transform:matrix(${a},${b},${d},${e},0,0);`
    );
  }

  function clipFor(el, c, r, basis, parentClip) {
    const clipX = c.overflowX !== "visible";
    const clipY = c.overflowY !== "visible";
    if (
      (!clipX && !clipY) ||
      c.display === "inline" ||
      c.display === "contents" ||
      el === document.body
    )
      return null;
    const sx = Math.abs(basis[0]) || 1,
      sy = Math.abs(basis[3]) || 1;
    const margin = c.overflowX === "clip" || c.overflowY === "clip" ? num(c.overflowClipMargin) : 0;
    const leftInset = Math.max(el.clientLeft, num(c.borderLeftWidth));
    const topInset = Math.max(el.clientTop, num(c.borderTopWidth));
    const left = r.left + (leftInset - margin) * sx;
    const top = r.top + (topInset - margin) * sy;
    const rightEdge = r.right - num(c.borderRightWidth) * sx;
    const bottomEdge = r.bottom - num(c.borderBottomWidth) * sy;
    const right =
      (rightEdge - left > (el.clientWidth + 1) * sx ? left + el.clientWidth * sx : rightEdge) +
      margin * sx;
    const bottom =
      (bottomEdge - top > (el.clientHeight + 1) * sy ? top + el.clientHeight * sy : bottomEdge) +
      margin * sy;
    const rClip = {
      left: clipX ? left : 0,
      top: clipY ? top : 0,
      right: clipX ? right : width,
      bottom: clipY ? bottom : height,
    };
    const local = intersection(parentClip, rClip);
    if (clipX && clipY && c.borderRadius !== "0px") {
      const inner = (key, edgeX, edgeY) => {
        const [a, b = a] = c.getPropertyValue(key).split(/\s+/);
        const radius = (value, size) =>
          value.endsWith("%") ? (num(value) / 100) * size : num(value);
        return [
          px(Math.max(0, radius(a, r.width / sx) - edgeX) * sx),
          px(Math.max(0, radius(b, r.height / sy) - edgeY) * sy),
        ];
      };
      const corners = [
        inner(radii[0], leftInset, topInset),
        inner(radii[1], num(c.borderRightWidth), topInset),
        inner(radii[2], num(c.borderRightWidth), num(c.borderBottomWidth)),
        inner(radii[3], leftInset, num(c.borderBottomWidth)),
      ];
      return {
        local,
        rClip,
        round: ` round ${corners.map(([x]) => x).join(" ")} / ${corners.map(([, y]) => y).join(" ")}`,
      };
    }
    return { local, rClip, round: "" };
  }

  function clipStyle(r, round = "") {
    return `clip-path:inset(${px(r.top)} ${px(width - r.right)} ${px(height - r.bottom)} ${px(r.left)}${round});`;
  }

  function bitmap(el, tag) {
    const w = tag === "img" ? el.naturalWidth : el.width;
    const h = tag === "img" ? el.naturalHeight : el.height;
    if (!(w > 0 && h > 0) || (tag === "img" && !el.complete)) return "";
    try {
      const canvas = document.createElement("canvas");
      const ratio = Math.min(1, 2048 / Math.max(w, h), Math.sqrt(1_500_000 / (w * h)));
      canvas.width = Math.max(1, Math.round(w * ratio));
      canvas.height = Math.max(1, Math.round(h * ratio));
      canvas.getContext("2d").drawImage(el, 0, 0, canvas.width, canvas.height);
      const png = canvas.toDataURL("image/png");
      if (png.length <= 1_500_000) return png;
      const webp = canvas.toDataURL("image/webp", 0.92);
      return webp.length < 1_500_000 ? webp : "";
    } catch {
      return "";
    } // e.g. an already loaded image without canvas read permission
  }

  const svgTags = new Set(
    (
      "svg g defs symbol use path rect circle ellipse line polyline polygon text tspan textPath " +
      "linearGradient radialGradient stop pattern marker mask clipPath filter feBlend feColorMatrix " +
      "feComponentTransfer feComposite feDropShadow feFlood feFuncA feFuncB feFuncG feFuncR feGaussianBlur " +
      "feMerge feMergeNode feMorphology feOffset feTurbulence feDisplacementMap feDiffuseLighting " +
      "feSpecularLighting feDistantLight fePointLight feSpotLight switch"
    ).split(" "),
  );
  const svgAttrs = new Set(
    (
      "viewBox preserveAspectRatio x y x1 x2 y1 y2 cx cy fx fy fr r rx ry width height d points pathLength " +
      "transform gradientTransform gradientUnits spreadMethod offset patternTransform patternUnits patternContentUnits " +
      "clipPathUnits maskUnits maskContentUnits markerUnits markerWidth markerHeight refX refY orient filterUnits primitiveUnits " +
      "in in2 result mode type values operator k1 k2 k3 k4 stdDeviation dx dy radius tableValues slope intercept " +
      "amplitude exponent baseFrequency numOctaves seed stitchTiles scale xChannelSelector yChannelSelector " +
      "surfaceScale diffuseConstant specularConstant specularExponent limitingConeAngle azimuth elevation pointsAtX " +
      "pointsAtY pointsAtZ z rotate textLength lengthAdjust startOffset method spacing"
    ).split(" "),
  );
  const svgPaint = (
    "fill fill-opacity fill-rule stroke stroke-width stroke-opacity stroke-linejoin stroke-linecap " +
    "stroke-dasharray stroke-dashoffset stroke-miterlimit clip-path clip-rule mask mask-type filter marker-start " +
    "marker-mid marker-end stop-color stop-opacity flood-color flood-opacity lighting-color color-interpolation " +
    "color-interpolation-filters vector-effect paint-order shape-rendering text-anchor dominant-baseline " +
    "alignment-baseline baseline-shift display visibility opacity transform transform-origin transform-box " +
    "overflow"
  ).split(" ");
  const svgIds = new Map();
  const svgPrefix =
    typeof options.idPrefix === "string" && /^[A-Za-z][A-Za-z0-9_-]{0,47}$/.test(options.idPrefix)
      ? options.idPrefix
      : "psc-svg";
  let nextSvgId = 0;
  for (const el of document.querySelectorAll("svg[id],svg [id]")) {
    if (svgTags.has(el.localName) && !svgIds.has(el.id))
      svgIds.set(el.id, `${svgPrefix}-${++nextSvgId}`);
  }
  function svgRef(value, el) {
    if (!value) return "";
    let id;
    if (value.startsWith("#")) id = value.slice(1);
    else {
      try {
        const target = new URL(value, el.baseURI);
        const current = new URL(document.URL);
        if (
          target.origin === current.origin &&
          target.pathname === current.pathname &&
          target.search === current.search
        )
          id = target.hash.slice(1);
      } catch {
        /* unsupported reference */
      }
    }
    const safe = svgIds.get(id);
    return safe ? `#${safe}` : "";
  }
  function svgToken(value, el) {
    const url = /^url\(\s*["']?([^"'\s)]+)["']?\s*\)(.*)$/i.exec(value);
    if (!url) return css(value);
    const ref = svgRef(url[1], el);
    return ref ? `url(${ref})${css(url[2])}` : css(url[2].trim());
  }
  // eslint-disable-next-line complexity -- SVG geometry, inherited styling, and references are resolved together.
  function vector(el, root = false) {
    const tag = el.localName;
    if (!svgTags.has(tag)) return "";
    const c = getComputedStyle(el);
    if (!root && c.display === "none") return "";
    let attrs = root ? ' xmlns="http://www.w3.org/2000/svg"' : "";
    attrs += attr("id", svgIds.get(el.id));
    for (const { name, value } of el.attributes) {
      if (
        svgAttrs.has(name) &&
        !(root && ["width", "height", "transform", "x", "y"].includes(name))
      )
        attrs += attr(name, value);
    }
    const href = svgRef(el.getAttribute("href") || el.getAttribute("xlink:href"), el);
    attrs += attr("href", href);
    const skipRoot = new Set([
      "display",
      "opacity",
      "transform",
      "transform-origin",
      "transform-box",
      "filter",
    ]);
    let styles = "";
    for (const key of svgPaint) {
      if (root && skipRoot.has(key)) continue;
      styles += cssRule(key, svgToken(c.getPropertyValue(key), el));
    }
    if (tag === "text" || tag === "tspan" || tag === "textPath") styles += pick(c, typography);
    if (root) styles += "display:block;width:100%;height:100%;";
    let children = "";
    for (const child of el.childNodes) {
      if (child.nodeType === 1) children += vector(child);
      else if (
        child.nodeType === 3 &&
        c.visibility === "visible" &&
        ["text", "tspan", "textPath"].includes(tag)
      )
        children += esc(child.data);
    }
    return `<${tag}${attrs}${styleAttr(styles)}>${children}</${tag}>`;
  }

  function textRect(rects) {
    let left = Infinity,
      top = Infinity,
      right = -Infinity,
      bottom = -Infinity;
    for (const r of rects) {
      left = Math.min(left, r.left);
      top = Math.min(top, r.top);
      right = Math.max(right, r.right);
      bottom = Math.max(bottom, r.bottom);
    }
    return { left, top, right, bottom, width: right - left, height: bottom - top };
  }
  function drawText(text, r, c, basis, deco, ellipsis, preserve = false) {
    if (!text || !hasArea(r)) return "";
    const sx = Math.abs(basis[0]) || 1,
      sy = Math.abs(basis[3]) || 1;
    const within = ellipsis && (r.left < ellipsis.left - 0.5 || r.right > ellipsis.right + 0.5);
    const left = within && c.direction === "rtl" ? Math.max(r.left, ellipsis.left) : r.left;
    const size = within
      ? `width:${px(Math.max(0, Math.min(r.right, ellipsis.right) - left) / sx)};overflow:hidden;text-overflow:ellipsis;`
      : "width:max-content;";
    const scale = sx === 1 && sy === 1 ? "" : `transform-origin:0 0;transform:scale(${sx},${sy});`;
    diagnostics.textRuns++;
    return `<span${classAttr("text")}${styleAttr(
      `left:${px(left)};top:${px(r.top)};${size}${scale}` +
        `line-height:${px(r.height / sy)};white-space:${preserve ? "pre" : "nowrap"};` +
        pick(c, typography) +
        deco,
    )}>${esc(text)}</span>`;
  }
  function textRuns(node, c, basis, clip, deco, ellipsis) {
    const input = node.data;
    if (!input) return "";
    const preserve = ["preserve", "preserve-spaces", "break-spaces"].includes(c.whiteSpaceCollapse);
    if (!preserve && !/\S/.test(input)) return "";
    const rectsFor = (start, end) => {
      range.setStart(node, start);
      range.setEnd(node, end);
      return Array.from(range.getClientRects()).filter((r) => r.width > 0.01 && r.height > 0.01);
    };
    const rects = rectsFor(0, input.length);
    if (!rects.some((r) => overlaps(r, clip))) return "";
    const sameLine = (a, b) => Math.abs(a.top - b.top) < 0.6;
    const emit = (start, end, rs) => {
      const r = textRect(rs);
      if (!overlaps(r, clip)) return "";
      const value = input.slice(start, end).replace(/[\r\n]+$/g, "");
      return drawText(value, r, c, basis, deco, ellipsis, preserve);
    };
    if (rects.every((r) => sameLine(rects[0], r))) return emit(0, input.length, rects);
    const offsets = Array.from(segmenter.segment(input), ({ index }) => index);
    offsets.push(input.length);
    let out = "";
    for (let start = 0; start + 1 < offsets.length; ) {
      const first = rectsFor(offsets[start], offsets[start + 1])[0];
      if (!first) {
        start++;
        continue;
      }
      let lo = start + 1,
        hi = offsets.length - 1;
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        if (rectsFor(offsets[start], offsets[mid]).every((r) => sameLine(first, r))) lo = mid;
        else hi = mid - 1;
      }
      out += emit(offsets[start], offsets[lo], rectsFor(offsets[start], offsets[lo]));
      start = lo;
    }
    return out;
  }

  function painted(c, background, includeBackground = true) {
    return (
      (includeBackground && visibleColor(c.backgroundColor)) ||
      !!background ||
      present(c.boxShadow) ||
      present(c.backdropFilter) ||
      (present(c.outlineStyle) && num(c.outlineWidth) && visibleColor(c.outlineColor)) ||
      ["top", "right", "bottom", "left"].some(
        (s) =>
          num(c.getPropertyValue(`border-${s}-width`)) &&
          visibleColor(c.getPropertyValue(`border-${s}-color`)),
      )
    );
  }
  function generated(el, pseudo, r, c, clip) {
    const p = getComputedStyle(el, pseudo);
    if (
      !present(p.content) ||
      p.display === "none" ||
      p.visibility !== "visible" ||
      !num(p.opacity)
    )
      return "";
    const image = backgroundImage(p.backgroundImage);
    const value = /^"([^"\\]*)"$/.exec(p.content)?.[1] || "";
    if (!painted(p, image) && !value) return "";
    if (
      p.position !== "absolute" ||
      c.position === "static" ||
      !/^[-\d.]+px$/.test(p.width) ||
      !/^[-\d.]+px$/.test(p.height)
    ) {
      diagnostics.unsupportedPseudos++;
      return "";
    }
    const w = num(p.width),
      h = num(p.height);
    const x =
      p.left === "auto"
        ? r.right - w - num(p.right) - num(c.borderRightWidth)
        : r.left + num(c.borderLeftWidth) + num(p.left);
    const y =
      p.top === "auto"
        ? r.bottom - h - num(p.bottom) - num(c.borderBottomWidth)
        : r.top + num(c.borderTopWidth) + num(p.top);
    if (!overlaps({ left: x, top: y, right: x + w, bottom: y + h }, clip)) return "";
    diagnostics.boxes++;
    return `<div${classAttr("box")}${styleAttr(
      position({ left: x, top: y, width: w, height: h }) +
        pick(p, [
          ...boxProperties,
          ...typography,
          ...decoration,
          "line-height",
          "white-space",
          "opacity",
          "transform",
          "transform-origin",
          "z-index",
        ]) +
        cssRule("background-image", image),
    )}>${esc(value)}</div>`;
  }

  function shapeClip(c, r) {
    const basic = css(c.clipPath);
    if (/^(?:inset|circle|ellipse|polygon|path|rect|xywh|shape)\(/.test(basic)) return basic;
    if (!["absolute", "fixed"].includes(c.position)) return "";
    const legacy = /^rect\(([^,]+),([^,]+),([^,]+),([^,]+)\)$/.exec(c.clip);
    if (!legacy) return "";
    const sides = legacy
      .slice(1)
      .map((s, i) => (s.trim() === "auto" ? [0, r.width, r.height, 0][i] : num(s)));
    return `inset(${px(sides[0])} ${px(r.width - sides[1])} ${px(r.height - sides[2])} ${px(sides[3])})`;
  }

  const topLayers = [];
  const forceTop = typeof options.topLayerSelector === "string" ? options.topLayerSelector : "";
  // eslint-disable-next-line complexity -- One walk handles element geometry, clipping, paint order, and text.
  function walk(el, parentClip, parentBasis, inheritedDecoration, rootOfLayer = false) {
    const tag = el.localName;
    if (omitted.has(tag)) return "";
    if (el.matches(defaultExclude) || extraExcludes.some((selector) => el.matches(selector))) {
      diagnostics.excludedOverlays++;
      return "";
    }
    // Native HTML popovers and dialogs escape the source tree's clipping and z-index.
    if (
      !rootOfLayer &&
      (el.matches(":popover-open,:modal") || (forceTop && el.matches(forceTop)))
    ) {
      topLayers.push(walk(el, viewport, identity, "", true));
      return "";
    }
    const c = getComputedStyle(el);
    if (
      c.display === "none" ||
      c.contentVisibility === "hidden" ||
      !num(c.opacity) ||
      (c.display !== "contents" &&
        c.contentVisibility === "auto" &&
        !el.checkVisibility({ contentVisibilityAuto: true }))
    )
      return "";
    if (embeds.has(tag)) {
      diagnostics.skippedEmbeds++;
      return "";
    }
    const ownVisible = c.visibility === "visible";
    const r = el.getBoundingClientRect();
    const basis = basisOf(c, parentBasis);
    const shape = shapeClip(c, r);
    if (shape) {
      parentClip = intersection(parentClip, r);
      if (!hasArea(parentClip)) return "";
    }
    const clip = clipFor(el, c, r, basis, parentClip);
    const innerClip = clip ? clip.local : parentClip;
    const includeBackground = el !== propagatedBackground;
    const bg = ownVisible && includeBackground ? backgroundImage(c.backgroundImage) : "";
    const paint = ownVisible && painted(c, bg, includeBackground);
    const decor = c.textDecorationLine !== "none" ? pick(c, decoration) : inheritedDecoration;
    const { attrs, hit } = ownVisible ? roleAndTestId(el, tag, c) : { attrs: "", hit: false };
    const sensitive = controls.has(tag) || el.isContentEditable;
    const special = !sensitive && ["svg", "img", "canvas"].includes(tag);
    let visual = "",
      childOutput = "";

    if (
      ownVisible &&
      hasArea(r) &&
      overlaps(r, parentClip, paint ? 48 : 0) &&
      (paint || hit || special || sensitive)
    ) {
      let contents = "";
      if (special && tag === "svg") {
        contents = vector(el, true);
        diagnostics.svg++;
      } else if (special) {
        const data = bitmap(el, tag);
        if (data) {
          contents = `<img alt="" draggable="false"${attr("src", data)}${styleAttr("display:block;width:100%;height:100%;" + pick(c, ["object-fit", "object-position"]))}>`;
          diagnostics.bitmaps++;
        } else diagnostics.droppedImages++;
      }
      if (contents || paint || hit || sensitive) {
        const rs =
          !special && !sensitive && c.display === "inline" ? Array.from(el.getClientRects()) : [r];
        for (const box of rs) {
          if (!hasArea(box) || !overlaps(box, parentClip, paint ? 48 : 0)) continue;
          visual += `<div${classAttr("box")}${visual ? "" : attrs}${styleAttr(
            geometry(box, basis, c) +
              pick(c, boxProperties) +
              cssRule("background-image", bg) +
              (includeBackground ? "" : "background-color:transparent;") +
              (hit && c.pointerEvents !== "none"
                ? `pointer-events:auto;${cssRule("cursor", css(c.cursor))}`
                : ""),
          )}>${contents}</div>`;
          diagnostics.boxes++;
        }
      }
    }
    if (sensitive && ownVisible && hasArea(r) && overlaps(r, parentClip))
      diagnostics.redactedControls++;
    if (!special && hasArea(innerClip)) {
      const ellipsis =
        c.textOverflow === "ellipsis"
          ? {
              left: r.left + num(c.paddingLeft) + num(c.borderLeftWidth),
              right: r.right - num(c.paddingRight) - num(c.borderRightWidth),
            }
          : null;
      if (sensitive) {
        if (ownVisible && tag !== "select" && el.matches(":placeholder-shown")) {
          const placeholder = el.getAttribute("placeholder");
          if (placeholder) {
            const p = getComputedStyle(el, "::placeholder");
            const lh = num(c.lineHeight) || num(c.fontSize) * 1.2;
            const inset = num(c.paddingTop) + num(c.borderTopWidth);
            const x = r.left + num(c.paddingLeft) + num(c.borderLeftWidth);
            const y = tag === "textarea" ? r.top + inset : r.top + (r.height - lh) / 2;
            childOutput = drawText(
              placeholder,
              { left: x, top: y, right: r.right, bottom: y + lh, height: lh },
              p,
              basis,
              "",
              null,
            );
          }
        }
      } else {
        if (ownVisible && hasArea(r) && overlaps(r, innerClip))
          childOutput += generated(el, "::before", r, c, innerClip);
        for (const node of el.childNodes) {
          if (node.nodeType === 1) childOutput += walk(node, innerClip, basis, decor);
          else if (node.nodeType === 3 && ownVisible)
            childOutput += textRuns(node, c, basis, innerClip, decor, ellipsis);
        }
        if (ownVisible && hasArea(r) && overlaps(r, innerClip))
          childOutput += generated(el, "::after", r, c, innerClip);
      }
    }
    if (clip && childOutput) {
      diagnostics.clippedContainers++;
      if (el.scrollLeft || el.scrollTop) diagnostics.scrolledContainers++;
      childOutput = `<div${classAttr("plane")}${styleAttr(clipStyle(clip.rClip, clip.round))}>${childOutput}</div>`;
    }
    if (!visual && !childOutput) return "";
    diagnostics.elements++;
    let content = visual + childOutput;
    if (shape) {
      diagnostics.clippedContainers++;
      const inverse = `left:${px(-r.left)};top:${px(-r.top)};right:auto;bottom:auto;width:${px(width)};height:${px(height)};`;
      content =
        `<div${classAttr("box")}${styleAttr(position(r) + cssRule("clip-path", shape))}>` +
        `<div${classAttr("plane")}${styleAttr(inverse)}>${content}</div></div>`;
    }
    const z = /^-?\d+$/.test(c.zIndex) ? cssRule("z-index", c.zIndex) : "";
    const group =
      z +
      (c.opacity !== "1" ? cssRule("opacity", css(c.opacity)) : "") +
      (present(c.filter) ? cssRule("filter", css(c.filter)) : "") +
      (c.mixBlendMode !== "normal" ? cssRule("mix-blend-mode", css(c.mixBlendMode)) : "") +
      (c.isolation === "isolate" ||
      present(c.transform) ||
      present(c.rotate) ||
      present(c.scale) ||
      present(c.translate) ||
      c.position === "fixed" ||
      c.position === "sticky"
        ? "isolation:isolate;"
        : "");
    const hints = visual ? "" : attrs;
    if (group) return `<div${classAttr("plane")}${hints}${styleAttr(group)}>${content}</div>`;
    if (hints) return `<div${hints} style="display:contents">${content}</div>`;
    return content;
  }

  const scope = "[data-paseo-capture]";
  const rules =
    `${scope}{position:relative;overflow:hidden;isolation:isolate;box-sizing:border-box;direction:ltr;}` +
    `${scope} :is(.psc-box,.psc-plane,.psc-text){position:absolute;box-sizing:border-box;margin:0;pointer-events:none;}` +
    `${scope} .psc-plane{inset:0;} ${scope} .psc-text{display:block;height:auto;min-width:0;padding:0;border:0;text-align:left;user-select:text;pointer-events:auto;}`;
  let fontRules = "";
  for (const font of Array.isArray(options.fonts) ? options.fonts : []) {
    if (
      !font ||
      typeof font.family !== "string" ||
      !/^[A-Za-z][ A-Za-z0-9_-]{0,79}$/.test(font.family) ||
      typeof font.data !== "string" ||
      font.data.length > 3_000_000 ||
      !/^data:font\/(?:woff|woff2);base64,[A-Za-z0-9+/]+={0,2}$/.test(font.data)
    )
      continue;
    const weight = /^\d{1,4}(?: \d{1,4})?$/.test(font.weight) ? font.weight : "400";
    const variant = ["normal", "italic", "oblique"].includes(font.style) ? font.style : "normal";
    const unicodeRange =
      /^(?:U\+[A-Fa-f0-9?]{1,6}(?:-[A-Fa-f0-9]{1,6})?)(?:\s*,\s*U\+[A-Fa-f0-9?]{1,6}(?:-[A-Fa-f0-9]{1,6})?)*$/.test(
        font.unicodeRange,
      )
        ? cssRule("unicode-range", font.unicodeRange)
        : "";
    fontRules += `@font-face{font-family:"${font.family}";src:url("${font.data}");font-weight:${weight};font-style:${variant};${unicodeRange}}`;
    diagnostics.fonts++;
  }
  const rootStyle = getComputedStyle(document.documentElement);
  const propagatedBackground =
    !visibleColor(rootStyle.backgroundColor) && rootStyle.backgroundImage === "none"
      ? document.body
      : null;
  const backdrop = propagatedBackground ? getComputedStyle(propagatedBackground) : rootStyle;
  const defaultBackground = rootStyle.colorScheme.split(/\s+/)[0] === "dark" ? "#121212" : "white";
  const backgroundColor = css(backdrop.backgroundColor);
  const background = visibleColor(backgroundColor) ? backgroundColor : defaultBackground;
  const body = walk(document.body, viewport, identity, "");
  const content = topLayers.length
    ? body +
      `<div class="psc-plane" style="z-index:2147480;isolation:isolate">${topLayers.join("")}</div>`
    : body;
  const frame = `<div data-paseo-capture="true"${styleAttr(
    `width:${px(width)};height:${px(height)};background-color:${background};` +
      cssRule("background-image", backgroundImage(backdrop.backgroundImage)) +
      pick(backdrop, ["background-repeat", "background-position", "background-size"]),
  )}>${content}</div>`;
  const html = options.fragment
    ? `<style>${fontRules}${rules}</style>${frame}`
    : '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'\">" +
      `<title>Paseo viewport</title><style>html,body{margin:0;padding:0;overflow:hidden}${fontRules}${rules}</style></head><body>${frame}</body></html>`;
  return { html, diagnostics };
};
