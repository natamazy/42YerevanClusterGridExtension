/**
 * 42 Cluster Map Enhancer — content script
 *
 * Runs on intra.42.fr / profile.intra.42.fr. When a #cluster-map element is
 * present:
 *  - compacts the dead vertical space the intra leaves between row groups
 *    (the seat SVG is laid out on a 600x800 canvas sized for the whole
 *    room, mostly empty) and tightens the viewBox to the seats' real bounds
 *  - lets CSS scale the resulting (much smaller) viewBox up to fill the
 *    available width responsively, which enlarges seats/avatars/labels
 *    proportionally for free - no per-element scale hacks needed
 *  - repositions row labels (e.g. "R18") to the right of their row, and
 *    reorders each seat's <text> before its <image> so an occupied seat's
 *    opaque photo paints over the seat number instead of under it
 *  - highlights occupied seats, adds hover tooltips, restyles the sidebar
 *    activity list
 * All enhancements are idempotent so they can be re-run safely whenever the
 * map re-renders (the intra updates seat occupancy live).
 */

(() => {
  const MAP_SELECTOR = "#cluster-map";
  const SVG_SELECTOR = ".map-container svg";

  // Small uniform breathing room between rows, in the SVG's own user units -
  // replaces both the "rows touching" (0 gap) and "rows far apart" (40+ gap)
  // cases the intra ships with.
  const ROW_GUTTER = 4;
  // Padding kept around the seats' bounding box once it becomes the viewBox.
  const EDGE_PADDING = 8;
  // Gap between a row's last seat and its room/row label (e.g. "R18").
  const ROW_LABEL_GAP = 4;

  // ---------------------------------------------------------------------
  // Compaction — remove dead space, then let CSS do the proportional scale
  // ---------------------------------------------------------------------

  /**
   * Slides each row group up to close gaps larger than ROW_GUTTER between
   * consecutive rows (e.g. the R18/R17 vs R16/R15 aisle gaps). Every rect,
   * image and text inside a row's <g> moves by the same delta, so seat
   * numbers and occupant photos stay aligned with their seat.
   */
  function compactRowGaps(svg) {
    const rowGroups = Array.from(svg.querySelectorAll(':scope > g[id^="row"]'));
    if (rowGroups.length === 0) return;

    const rows = rowGroups
      .map((group) => {
        const rects = Array.from(group.querySelectorAll("rect"));
        if (rects.length === 0) return null;
        const tops = rects.map((r) => parseFloat(r.getAttribute("y")) || 0);
        const heights = rects.map((r) => parseFloat(r.getAttribute("height")) || 20);
        return { group, top: Math.min(...tops), height: Math.max(...heights) };
      })
      .filter(Boolean)
      .sort((a, b) => a.top - b.top);

    if (rows.length === 0) return;

    let cursor = rows[0].top;
    rows.forEach((row) => {
      const delta = cursor - row.top;
      if (delta !== 0) {
        row.group.querySelectorAll("rect, image, text").forEach((el) => {
          const y = parseFloat(el.getAttribute("y"));
          if (!Number.isNaN(y)) el.setAttribute("y", (y + delta).toFixed(1));
        });
      }
      cursor += row.height + ROW_GUTTER;
    });
  }

  /**
   * Row/floor labels (e.g. "R18") live inside the same <g> as their row's
   * seats - they carry an id attribute, unlike per-seat number labels.
   * Moves each one to the right of its row's last seat so it reads as a
   * row label instead of overlapping the seat grid.
   */
  function positionRowLabels(svg) {
    svg.querySelectorAll(':scope > g[id^="row"]').forEach((group) => {
      const label = group.querySelector("text[id]");
      if (!label) return;

      const rects = Array.from(group.querySelectorAll("rect"));
      if (rects.length === 0) return;

      const top = Math.min(...rects.map((r) => parseFloat(r.getAttribute("y")) || 0));
      const height = Math.max(...rects.map((r) => parseFloat(r.getAttribute("height")) || 20));
      const right = Math.max(
        ...rects.map((r) => (parseFloat(r.getAttribute("x")) || 0) + (parseFloat(r.getAttribute("width")) || 0))
      );

      label.setAttribute("x", (right + ROW_LABEL_GAP).toFixed(1));
      label.setAttribute("y", (top + height / 2).toFixed(1));
      label.setAttribute("text-anchor", "start");
      label.setAttribute("dominant-baseline", "middle");
    });
  }

  /**
   * Shrinks the viewBox to tightly wrap the seats (rects/images) and row
   * labels instead of the original 600x800 canvas, most of which is unused
   * margin. A tighter viewBox means the same CSS width:100% maps to a much
   * higher user-unit density, which is what actually makes seats/avatars/
   * text render bigger. Must run after positionRowLabels() so the labels'
   * new (right-of-row) position is accounted for, or they'd get clipped.
   */
  function tightenViewBox(svg) {
    const boxed = svg.querySelectorAll("rect, image");
    if (boxed.length === 0) return;

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    boxed.forEach((el) => {
      const x = parseFloat(el.getAttribute("x")) || 0;
      const y = parseFloat(el.getAttribute("y")) || 0;
      const w = parseFloat(el.getAttribute("width")) || 0;
      const h = parseFloat(el.getAttribute("height")) || 0;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x + w);
      maxY = Math.max(maxY, y + h);
    });

    // Row labels sit to the right of their row, anchored at "start" - their
    // visual extent runs from their x to roughly x + (text length * font
    // size), and would otherwise get cut off by the tightened viewBox.
    svg.querySelectorAll("text[id]").forEach((label) => {
      const x = parseFloat(label.getAttribute("x")) || 0;
      const fontSize = parseFloat(label.getAttribute("font-size")) || 16;
      const estimatedWidth = label.textContent.trim().length * fontSize * 0.65;
      maxX = Math.max(maxX, x + estimatedWidth);
    });

    if (!Number.isFinite(minX)) return;

    const x = minX - EDGE_PADDING;
    const y = minY - EDGE_PADDING;
    const width = maxX - minX + EDGE_PADDING * 2;
    const height = maxY - minY + EDGE_PADDING * 2;

    svg.setAttribute("viewBox", `${x.toFixed(1)} ${y.toFixed(1)} ${width.toFixed(1)} ${height.toFixed(1)}`);
  }

  /**
   * Compacts the layout once per SVG, then hands sizing over to CSS
   * (width: 100%; height: auto in styles.css) instead of fixed pixel
   * attributes, so the grid scales responsively with its flex container
   * and never forces horizontal overflow.
   */
  function compactSvg(svg) {
    if (svg.dataset.cmeCompacted) return;
    svg.dataset.cmeCompacted = "1";

    compactRowGaps(svg);
    positionRowLabels(svg);
    tightenViewBox(svg);

    svg.removeAttribute("width");
    svg.removeAttribute("height");
    svg.style.removeProperty("width");
    svg.style.removeProperty("height");
  }

  // ---------------------------------------------------------------------
  // Seat number labels — re-center on their own seat, enlarge a bit more
  // ---------------------------------------------------------------------

  function enhanceSeatLabels(svg) {
    svg.querySelectorAll("text").forEach((text) => {
      if (text.dataset.cmeProcessed) return;
      text.dataset.cmeProcessed = "1";

      text.style.fontWeight = "700";
      text.style.pointerEvents = "none";

      // Floor/room labels (e.g. "R6") carry their own id and already have a
      // sensible position and font-size - leave them alone beyond the bold
      // weight above. Only per-seat number labels (no id) get recentered.
      if (text.id) return;

      // Markup order per seat is <rect>, <image>, <text>, so the seat's
      // rect is always two siblings back from its number label. (Don't use
      // a group-wide rect lookup - every seat in the row shares one <g>,
      // so that would match the first rect for every label in the row.)
      const image = text.previousElementSibling;
      const rect = image && image.previousElementSibling;
      if (!rect || rect.tagName.toLowerCase() !== "rect" || image.tagName.toLowerCase() !== "image") return;

      // SVG paints in DOM order, so <text> after <image> draws the number
      // on top of the occupant's photo. Reorder to <rect>, <text>, <image>
      // instead: an occupied seat's opaque photo then naturally paints over
      // (hides) the number, while an empty seat's transparent image
      // (xlink:href="") lets the number show straight through - no JS
      // needed to react to occupancy changes, it's just paint order.
      image.parentNode.insertBefore(text, image);

      const rx = parseFloat(rect.getAttribute("x")) || 0;
      const ry = parseFloat(rect.getAttribute("y")) || 0;
      const rw = parseFloat(rect.getAttribute("width")) || 16;
      const rh = parseFloat(rect.getAttribute("height")) || 20;

      text.setAttribute("x", rx + rw / 2);
      text.setAttribute("y", ry + rh / 2);
      text.setAttribute("text-anchor", "middle");
      text.setAttribute("dominant-baseline", "middle");

      const currentFontSize = parseFloat(text.getAttribute("font-size")) || 8;
      text.setAttribute("font-size", (currentFontSize * 1.15).toFixed(1));
    });
  }

  // ---------------------------------------------------------------------
  // Occupied seat avatars — ensure a tooltip login is available
  // ---------------------------------------------------------------------

  function getImageHref(image) {
    return (
      image.getAttribute("xlink:href") ||
      image.getAttributeNS("http://www.w3.org/1999/xlink", "href") ||
      image.getAttribute("href") ||
      ""
    );
  }

  /**
   * Occupied seats have an <image> with a non-empty href. If the page
   * hasn't already annotated it with data-tooltip-login, derive the login
   * from the image filename so the hover tooltip still works. Sizing is
   * intentionally left alone here - compactSvg()/CSS scale every seat
   * (and therefore every avatar) proportionally already.
   */
  function enhanceSeatImages(svg) {
    svg.querySelectorAll("image").forEach((image) => {
      if (image.dataset.tooltipLogin) return;

      const href = getImageHref(image);
      if (!href) return;

      const filename = href.split("/").pop().split("?")[0];
      const login = filename.replace(/\.[a-zA-Z0-9]+$/, "");
      if (login) {
        image.dataset.tooltipLogin = login;
      }
    });
  }

  // ---------------------------------------------------------------------
  // Hover tooltip (single shared element, event delegation)
  // ---------------------------------------------------------------------

  let tooltipEl = null;

  function ensureTooltipElement() {
    if (tooltipEl) return tooltipEl;
    tooltipEl = document.createElement("div");
    tooltipEl.id = "cme-tooltip";
    tooltipEl.className = "cme-tooltip";
    document.body.appendChild(tooltipEl);
    return tooltipEl;
  }

  function setupTooltipDelegation() {
    if (document.documentElement.dataset.cmeTooltipBound) return;
    document.documentElement.dataset.cmeTooltipBound = "1";

    document.addEventListener("mouseover", (event) => {
      const target = event.target.closest && event.target.closest("image[data-tooltip-login]");
      if (!target) return;
      const tooltip = ensureTooltipElement();
      tooltip.textContent = target.dataset.tooltipLogin;
      tooltip.classList.add("cme-tooltip-visible");
    });

    document.addEventListener("mousemove", (event) => {
      if (!tooltipEl || !tooltipEl.classList.contains("cme-tooltip-visible")) return;
      tooltipEl.style.left = `${event.clientX + 16}px`;
      tooltipEl.style.top = `${event.clientY + 16}px`;
    });

    document.addEventListener("mouseout", (event) => {
      const target = event.target.closest && event.target.closest("image[data-tooltip-login]");
      if (!target || !tooltipEl) return;
      tooltipEl.classList.remove("cme-tooltip-visible");
    });
  }

  // ---------------------------------------------------------------------
  // Activity list styling helpers (logged-on/off indicators)
  // ---------------------------------------------------------------------

  function enhanceActivityList() {
    document.querySelectorAll("ul.activity-list li").forEach((li) => {
      if (li.dataset.cmeClassified) return;
      li.dataset.cmeClassified = "1";

      const text = li.textContent.toLowerCase();
      if (text.includes("logged in") || text.includes("connecté") || li.classList.contains("logged_in")) {
        li.classList.add("cme-activity-online");
      } else if (
        text.includes("logged out") ||
        text.includes("déconnecté") ||
        li.classList.contains("logged_out")
      ) {
        li.classList.add("cme-activity-offline");
      }
    });
  }

  // ---------------------------------------------------------------------
  // Orchestration
  // ---------------------------------------------------------------------

  function processClusterMap() {
    const clusterMap = document.querySelector(MAP_SELECTOR);
    if (!clusterMap) return false;

    setupTooltipDelegation();

    document.querySelectorAll(SVG_SELECTOR).forEach((svg) => {
      compactSvg(svg);
      enhanceSeatLabels(svg);
      enhanceSeatImages(svg);
    });

    enhanceActivityList();
    return true;
  }

  function debounce(fn, delay) {
    let timer = null;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), delay);
    };
  }

  const debouncedProcess = debounce(processClusterMap, 200);

  function startObserving() {
    const observer = new MutationObserver(debouncedProcess);
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }

  // Initial attempt (the map may already be in the DOM) plus a mutation
  // observer to catch it loading asynchronously or re-rendering live.
  processClusterMap();
  startObserving();
})();
