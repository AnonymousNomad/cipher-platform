// THE PLAN-OF-RECORD NOTE - the line beside the PAUSE and STOP controls.
//
// The DOM proves the element exists and holds a string. It does not prove
// the line is on screen: an element can sit at zero size, be hidden by an
// ancestor, be clipped by its own box, or be pushed out of the window while
// the DOM still reads correctly. The same string can also be the WRONG
// string - a panel that says NO PLAN OF RECORD while a plan of record is
// loaded is a composition that contradicts itself.
//
// This probe measures the RENDERED state of #cc-objective-note and returns
// the rectangle it occupies, so an inspection crop can be taken at exactly
// that rectangle instead of at an approximate one.
//
// It is page-evaluable and closes over nothing, exactly like
// measureTextIntegrity.

export function measureObjectiveNote() {
  const el = document.getElementById('cc-objective-note');
  if (!el) return { present: false, reason: 'ELEMENT_ABSENT' };
  const rect = el.getBoundingClientRect();
  const style = window.getComputedStyle(el);
  const text = String(el.textContent || '').trim();
  const clippedX = el.scrollWidth > el.clientWidth + 1;
  const clippedY = el.scrollHeight > el.clientHeight + 1;
  const visible = rect.width > 0 && rect.height > 0
    && style.display !== 'none'
    && style.visibility !== 'hidden'
    && Number(style.opacity || '1') > 0;
  const inViewport = visible
    && rect.left >= -1 && rect.top >= -1
    && rect.right <= window.innerWidth + 1
    && rect.bottom <= window.innerHeight + 1;
  return {
    present: true,
    text,
    rect: {
      x: Math.round(rect.x * 100) / 100,
      y: Math.round(rect.y * 100) / 100,
      width: Math.round(rect.width * 100) / 100,
      height: Math.round(rect.height * 100) / 100
    },
    visible: visible,
    in_viewport: inViewport,
    color: style.color,
    font: style.font,
    font_size: style.fontSize,
    opacity: style.opacity,
    display: style.display,
    visibility: style.visibility,
    client_width: el.clientWidth,
    scroll_width: el.scrollWidth,
    client_height: el.clientHeight,
    scroll_height: el.scrollHeight,
    clipped_x: clippedX,
    clipped_y: clippedY,
    readable: text.length > 0 && !clippedX && !clippedY,
    reason: null
  };
}
