const paths = {
  shelf: '<path d="M3 4h3v16H3zM9 4h3v16H9zM15 5l3-1 4 15-3 1z"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-14 4h2m4 0h2"/>',
  finished: '<path d="M6 3.5h11.5A1.5 1.5 0 0 1 19 5v15H7a3 3 0 0 1-3-3V6a2.5 2.5 0 0 1 2-2.5Zm-2 14A2.5 2.5 0 0 1 6.5 15H19"/><path d="m8 9 2.2 2.2L15 6.8"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.5 1.5m11.2 11.2 1.5 1.5M4.9 19.1l1.5-1.5M17.6 6.4l1.5-1.5"/>',
  bookmark: '<path d="M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4z"/>',
  book: '<path d="M3 4.5c3.5-1 6.5 0 9 2.5 2.5-2.5 5.5-3.5 9-2.5v14c-3.5-1-6.5 0-9 2-2.5-2-5.5-3-9-2zm9 3v13"/>',
  check: '<path d="m4.5 12.5 5 5L20 6.8"/>',
  arrow: '<path d="M5 12h14m-5-5 5 5-5 5"/>',
  flame: '<path d="M12 2c1 4-2 5-2 8 2-.3 3-2.5 3.5-3.5 2 2 5 4.4 5 8.4A6.5 6.5 0 1 1 6 13c.3-2 1.9-4.1 3.5-6.1-.4 3.2.1 3.8.4 4.3C12 8.4 13 6 12 2Z"/>',
  layers: '<path d="m3 8 9-5 9 5-9 5zM3 12l9 5 9-5M3 16l9 5 9-5"/>',
  spark: '<path d="m12 2 2.3 7.7L22 12l-7.7 2.3L12 22l-2.3-7.7L2 12l7.7-2.3z"/>'
};
export function icon(name, size=20) {
  return '<svg aria-hidden="true" focusable="false" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">'+paths[name]+'</svg>';
}
