// Turns the blue fabric in the generated art (sleepsuit, crib sheet) into a gender-neutral sage green.
// Runs inside the page: recolor(imageData, rule) changes only pixels whose hue, saturation and lightness match the rule.
module.exports = `
function recolor(data, rule) {
  const d = data.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, c = max - min;
    if (!c) continue;
    const s = c / (1 - Math.abs(2 * l - 1));
    let h = max === r ? ((g - b) / c) % 6 : max === g ? (b - r) / c + 2 : (r - g) / c + 4;
    h = (h * 60 + 360) % 360;
    if (h < rule.hue[0] || h > rule.hue[1] || s < rule.minS || l < rule.l[0] || l > rule.l[1]) continue;
    const nh = rule.to.h, ns = Math.min(1, s * rule.to.s), nl = Math.max(0, l + rule.to.l);
    const C = (1 - Math.abs(2 * nl - 1)) * ns, X = C * (1 - Math.abs(((nh / 60) % 2) - 1)), m = nl - C / 2;
    const [R, G, B] = nh < 60 ? [C, X, 0] : nh < 120 ? [X, C, 0] : nh < 180 ? [0, C, X] : nh < 240 ? [0, X, C] : nh < 300 ? [X, 0, C] : [C, 0, X];
    d[i] = Math.round((R + m) * 255); d[i + 1] = Math.round((G + m) * 255); d[i + 2] = Math.round((B + m) * 255);
  }
  return data;
}
window.recolor = recolor;
`;
