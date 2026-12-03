/**
 * Preview bridge script.
 *
 * Intended to be injected into the `<head>` of a generated app's HTML so the
 * parent editor (this Next.js app) can:
 *
 *   1. Toggle an "edit mode" overlay that outlines blocks on hover, selects on
 *      click, and messages back the selected element path + text.
 *   2. On request, serialise a shallow DOM tree into "layer" nodes for the
 *      Layers panel.
 *
 * Contract with the parent (see `EditorPreview.tsx` + `LayersPanel.tsx`):
 *
 *   parent -> iframe:
 *     { type: "nexium:edit-mode", enabled: boolean }
 *     { type: "nexium:layers:request" }
 *
 *   iframe -> parent:
 *     { type: "nexium:selection", tag, label, text, path }
 *     { type: "nexium:layers:tree", nodes: LayerNode[] }
 *
 * Kept as a plain-JS ES module-less script so the generated app can load it
 * with a single `<script src="/preview-edit-mode.js" defer></script>` tag
 * regardless of its build system.
 */
(function () {
  if (typeof window === "undefined") return
  if (window.__nexiumBridgeInstalled) return
  window.__nexiumBridgeInstalled = true

  var STYLE_ID = "nexium-edit-mode-style"
  var BADGE_ID = "nexium-edit-mode-badge"
  var HIGHLIGHT_CLASS = "__nexium-highlight"
  var SELECTED_CLASS = "__nexium-selected"

  var editMode = false
  var hovered = null
  var selected = null

  function installStyles() {
    if (document.getElementById(STYLE_ID)) return
    var style = document.createElement("style")
    style.id = STYLE_ID
    style.textContent =
      "." + HIGHLIGHT_CLASS + "{outline:2px dashed #6366f1 !important;outline-offset:2px !important;cursor:pointer !important;}" +
      "." + SELECTED_CLASS + "{outline:2px solid #6366f1 !important;outline-offset:2px !important;}"
    document.head.appendChild(style)
  }

  function removeStyles() {
    var s = document.getElementById(STYLE_ID)
    if (s && s.parentNode) s.parentNode.removeChild(s)
    clearHover()
    clearSelected()
  }

  function clearHover() {
    if (hovered) {
      hovered.classList.remove(HIGHLIGHT_CLASS)
      hovered = null
    }
  }

  function clearSelected() {
    if (selected) {
      selected.classList.remove(SELECTED_CLASS)
      selected = null
    }
  }

  function pathFor(el) {
    var parts = []
    var node = el
    while (node && node.nodeType === 1 && node !== document.body && parts.length < 6) {
      var seg = node.tagName.toLowerCase()
      if (node.id) seg += "#" + node.id
      else if (node.className && typeof node.className === "string") {
        var cls = node.className.trim().split(/\s+/).slice(0, 2).join(".")
        if (cls) seg += "." + cls
      }
      parts.unshift(seg)
      node = node.parentElement
    }
    return parts.join(" > ")
  }

  function labelFor(el) {
    var aria = el.getAttribute && el.getAttribute("aria-label")
    if (aria) return aria
    var text = (el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 64)
    if (text) return text
    return el.tagName.toLowerCase()
  }

  function onMouseOver(ev) {
    if (!editMode) return
    var target = ev.target
    if (!target || target === document.body || target === document.documentElement) return
    if (target === hovered) return
    clearHover()
    hovered = target
    hovered.classList.add(HIGHLIGHT_CLASS)
  }

  function onMouseOut(ev) {
    if (!editMode) return
    var target = ev.target
    if (target === hovered) clearHover()
  }

  function onClick(ev) {
    if (!editMode) return
    ev.preventDefault()
    ev.stopPropagation()
    var target = ev.target
    if (!target || target.nodeType !== 1) return
    clearHover()
    clearSelected()
    selected = target
    selected.classList.add(SELECTED_CLASS)
    try {
      var targetOrigin = parentOrigin || "*"
      window.parent.postMessage(
        {
          type: "nexium:selection",
          tag: target.tagName.toLowerCase(),
          label: labelFor(target),
          text: (target.textContent || "").trim().slice(0, 240),
          path: pathFor(target),
        },
        targetOrigin,
      )
    } catch {
      // ignore — parent may be cross-origin
    }
  }

  function installBadge() {
    if (document.getElementById(BADGE_ID)) return
    var b = document.createElement("div")
    b.id = BADGE_ID
    b.textContent = "Edit mode"
    b.setAttribute("style", [
      "position:fixed",
      "right:16px",
      "bottom:16px",
      "z-index:2147483647",
      "padding:6px 10px",
      "border-radius:9999px",
      "background:#6366f1",
      "color:#fff",
      "font:600 11px/1 system-ui,-apple-system,Segoe UI,sans-serif",
      "box-shadow:0 8px 24px rgba(99,102,241,.35)",
      "pointer-events:none",
    ].join(";"))
    document.body.appendChild(b)
  }

  function removeBadge() {
    var b = document.getElementById(BADGE_ID)
    if (b && b.parentNode) b.parentNode.removeChild(b)
  }

  function enable() {
    if (editMode) return
    editMode = true
    installStyles()
    installBadge()
    document.addEventListener("mouseover", onMouseOver, true)
    document.addEventListener("mouseout", onMouseOut, true)
    document.addEventListener("click", onClick, true)
  }

  function disable() {
    if (!editMode) return
    editMode = false
    document.removeEventListener("mouseover", onMouseOver, true)
    document.removeEventListener("mouseout", onMouseOut, true)
    document.removeEventListener("click", onClick, true)
    removeStyles()
    removeBadge()
  }

  // --- Layers tree --------------------------------------------------------

  var BLOCK_TAGS = [
    "SECTION",
    "HEADER",
    "FOOTER",
    "MAIN",
    "NAV",
    "ARTICLE",
    "ASIDE",
    "FORM",
  ]
  var MAX_NODES = 200
  var MAX_DEPTH = 5

  function nodeId(el, idx) {
    return (
      el.tagName.toLowerCase() +
      ":" +
      (el.id || el.getAttribute("data-section") || idx)
    )
  }

  function isBlockLike(el) {
    if (!el || el.nodeType !== 1) return false
    if (BLOCK_TAGS.indexOf(el.tagName) !== -1) return true
    var role = el.getAttribute && el.getAttribute("role")
    if (role === "region" || role === "navigation") return true
    var cls = (el.className || "") + ""
    return /\b(section|hero|container|page|wrapper)\b/i.test(cls)
  }

  function serialize(el, depth, counter) {
    if (!el || depth > MAX_DEPTH || counter.count >= MAX_NODES) return null
    counter.count += 1
    var children = []
    for (var i = 0; i < el.children.length; i++) {
      var child = el.children[i]
      if (!isBlockLike(child)) continue
      var node = serialize(child, depth + 1, counter)
      if (node) children.push(node)
    }
    return {
      id: nodeId(el, counter.count),
      tag: el.tagName.toLowerCase(),
      label: labelFor(el),
      text: (el.textContent || "").trim().slice(0, 80),
      children: children,
    }
  }

  function buildLayers() {
    var counter = { count: 0 }
    var roots = []
    var candidates = document.body
      ? document.body.children
      : []
    for (var i = 0; i < candidates.length; i++) {
      var el = candidates[i]
      if (!isBlockLike(el)) {
        // If top-level isn't a block, still recurse into it.
        for (var j = 0; j < el.children.length; j++) {
          var c = el.children[j]
          if (isBlockLike(c)) {
            var nested = serialize(c, 1, counter)
            if (nested) roots.push(nested)
          }
        }
        continue
      }
      var node = serialize(el, 0, counter)
      if (node) roots.push(node)
    }
    return roots
  }

  function postLayers() {
    try {
      var targetOrigin = parentOrigin || "*"
      window.parent.postMessage(
        { type: "nexium:layers:tree", nodes: buildLayers() },
        targetOrigin,
      )
    } catch {
      // ignore
    }
  }

  // --- Parent -> iframe protocol -----------------------------------------

  var parentOrigin = null
  try {
    if (window.parent !== window && document.referrer) {
      parentOrigin = new URL(document.referrer).origin
    }
  } catch {
    // ignore
  }

  function isAllowedOrigin(origin) {
    if (!parentOrigin) return true
    return origin === parentOrigin
  }

  window.addEventListener("message", function (ev) {
    if (!isAllowedOrigin(ev.origin)) return
    var data = ev.data
    if (!data || typeof data !== "object") return
    if (data.type === "nexium:edit-mode") {
      if (data.enabled) enable()
      else disable()
    } else if (data.type === "nexium:layers:request") {
      postLayers()
    }
  })

  // On load, announce ourselves so the parent can initialise if the preview
  // was already on the "Visual editor" tab.
  try {
    var announceOrigin = parentOrigin || "*"
    window.parent.postMessage({ type: "nexium:bridge-ready" }, announceOrigin)
  } catch {
    // ignore
  }
})()
