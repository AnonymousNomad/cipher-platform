// TEXT INTEGRITY - a text that is RENDERED but cannot be READ is not a verdict.
//
// The command centre inherited the retained record stack styling for the gate
// verdict element (.step .sb): white-space:nowrap; overflow:hidden;
// text-overflow:ellipsis. That rule silently truncated the honest verdict
// "NOT EVALUATED - NO ATTEMPT RECORDED" down to "NOT EVALUATED - NO ATTEMPT RECO..."
// at 1440x900. The DOM still held the full string, so a DOM-only check passed
// while the operator read a cut verdict.
//
// This probe measures the RENDERED geometry. An element is truncated when its
// scroll width exceeds its client width (the ellipsis is engaged) or its scroll
// height exceeds its client height (a line is cut off). It is page-evaluable:
// it uses only DOM APIs and closes over nothing.

export function measureTextIntegrity() {
  const flat = (value) => String(value || "").split(String.fromCharCode(10)).map((part) => part.trim()).filter(Boolean).join(" ");
  const scopes = Array.prototype.slice.call(document.querySelectorAll(".runview, .resview"));
  const truncated = [];
  scopes.forEach((scope) => {
    const scopeName = scope.id || String(scope.className || "scope");
    Array.prototype.slice.call(scope.querySelectorAll("*")).forEach((node) => {
      const style = window.getComputedStyle(node);
      if (!style) return;
      const text = flat(node.textContent);
      if (!text) return;
      const ellipsis = style.textOverflow === "ellipsis";
      const clipsX = style.overflowX === "hidden" || style.overflowX === "clip";
      const clipsY = style.overflowY === "hidden" || style.overflowY === "clip";
      const cutX = node.scrollWidth > node.clientWidth + 1 && (ellipsis || clipsX);
      const cutY = node.scrollHeight > node.clientHeight + 1 && (clipsY || ellipsis);
      if (!cutX && !cutY) return;
      truncated.push({
        scope: scopeName,
        tag: String(node.tagName || "").toLowerCase(),
        id: String(node.id || ""),
        class: String(node.className || ""),
        text_overflow: style.textOverflow,
        overflow_x: style.overflowX,
        overflow_y: style.overflowY,
        white_space: style.whiteSpace,
        client_width: node.clientWidth,
        scroll_width: node.scrollWidth,
        client_height: node.clientHeight,
        scroll_height: node.scrollHeight,
        cut_x: Boolean(cutX),
        cut_y: Boolean(cutY),
        text: text
      });
    });
  });
  const gateVerdicts = Array.prototype.slice.call(
    document.querySelectorAll(".runview #cc-gates .step .sb, .resview #cc-gates .step .sb")
  ).filter((node) => node.clientWidth > 0).map((node) => {
    const style = window.getComputedStyle(node);
    const text = flat(node.textContent);
    const cutX = node.scrollWidth > node.clientWidth + 1;
    const cutY = node.scrollHeight > node.clientHeight + 1;
    return {
      text: text,
      client_width: node.clientWidth,
      scroll_width: node.scrollWidth,
      client_height: node.clientHeight,
      scroll_height: node.scrollHeight,
      white_space: style ? style.whiteSpace : null,
      text_overflow: style ? style.textOverflow : null,
      cut_x: Boolean(cutX),
      cut_y: Boolean(cutY),
      readable: !cutX && !cutY && text.length > 0
    };
  });
  const ok = truncated.length === 0 && gateVerdicts.every((entry) => entry.readable === true);
  return {
    ok: ok,
    truncated_count: truncated.length,
    truncated: truncated,
    gate_verdict_count: gateVerdicts.length,
    gate_verdicts: gateVerdicts,
    reason: ok
      ? null
      : (truncated.length
        ? "TEXT IS RENDERED BUT CLIPPED - the operator cannot read it"
        : "A GATE VERDICT IS RENDERED BUT CUT OFF")
  };
}
