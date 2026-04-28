/**
 * Template renderer: produces the recruiting-standard intro card as a PNG
 * (3-second still in the final reel) and computes drawtext arguments for the
 * per-clip overlay (distance + hangtime + type) and first-clip kicker arrow.
 *
 * Sizing rationale: 1920×1080 final canvas. Bottom-right overlay box, large
 * enough to read on a phone but never covers the bottom third of the field
 * where the ball flight needs to stay visible.
 */

const Template = (() => {
  const W = 1920, H = 1080;

  function renderIntroCard(bio) {
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');

    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#0b1220');
    grad.addColorStop(1, '#06140a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = '#22c55e';
    ctx.fillRect(0, 0, W, 14);
    ctx.fillRect(0, H - 14, W, 14);

    ctx.fillStyle = '#22c55e';
    ctx.font = 'bold 40px -apple-system, "Helvetica Neue", Arial';
    ctx.textBaseline = 'top';
    ctx.fillText((bio.classYear || '').toString().toUpperCase() + ' · ' + (bio.position || ''), 100, 110);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 140px -apple-system, "Helvetica Neue", Arial';
    ctx.fillText(bio.name || 'Athlete', 100, 170);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '46px -apple-system, "Helvetica Neue", Arial';
    const sub = [];
    if (bio.jersey) sub.push('#' + bio.jersey);
    if (bio.school) sub.push(bio.school);
    ctx.fillText(sub.join('  ·  '), 100, 340);

    const stats = [];
    if (bio.height) stats.push(['HT', bio.height]);
    if (bio.weight) stats.push(['WT', bio.weight + ' lb']);
    if (bio.gpa) stats.push(['GPA', bio.gpa]);

    let x = 100, y = 520;
    const tileW = 320, tileH = 160;
    ctx.font = 'bold 28px -apple-system';
    stats.forEach(([label, value], i) => {
      ctx.fillStyle = 'rgba(34,197,94,0.10)';
      ctx.fillRect(x + i * (tileW + 24), y, tileW, tileH);
      ctx.strokeStyle = '#22c55e';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + i * (tileW + 24), y, tileW, tileH);

      ctx.fillStyle = '#22c55e';
      ctx.font = 'bold 28px -apple-system';
      ctx.fillText(label, x + i * (tileW + 24) + 24, y + 24);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 64px -apple-system';
      ctx.fillText(value, x + i * (tileW + 24) + 24, y + 64);
    });

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '32px -apple-system';
    let footerY = 770;
    if (bio.hudl) { ctx.fillText('Hudl: ' + bio.hudl, 100, footerY); footerY += 50; }
    if (bio.email) { ctx.fillText('Contact: ' + bio.email, 100, footerY); }

    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.font = '20px -apple-system';
    ctx.fillText('FILMED FOR EVALUATION · LANDSCAPE 16:9 · UNCUT BALL FLIGHT', 100, H - 60);

    return c;
  }

  function canvasToPngBlob(canvas) {
    return new Promise(resolve => canvas.toBlob(b => resolve(b), 'image/png'));
  }

  // Builds a per-clip drawtext filter chain. distance/hangtime may be empty.
  function overlayFilter({ distance, hangtime, type, fontPath }) {
    const parts = [];
    if (distance) parts.push(distance + ' yd');
    if (hangtime) parts.push((+hangtime).toFixed(2) + ' s');
    if (type) parts.push(type);
    if (parts.length === 0) return null;
    const text = parts.join('   ').replace(/:/g, '\\:').replace(/'/g, "\\'");
    const f = fontPath ? `fontfile=${fontPath}:` : '';
    return `drawtext=${f}text='${text}':x=w-tw-48:y=h-th-48:fontsize=56:fontcolor=white:box=1:boxcolor=black@0.55:boxborderw=18`;
  }

  // Identifier overlay for first clip (kicker arrow). xy in 0..1 normalized coords.
  // We draw a rectangle box-arrow + jersey number using ffmpeg drawbox + drawtext.
  function identifierFilter({ jersey, anchorX, anchorY, fontPath }) {
    if (anchorX == null || anchorY == null) return null;
    const px = Math.round(anchorX * W);
    const py = Math.round(anchorY * H);
    const boxW = 220, boxH = 90;
    const bx = Math.max(20, Math.min(W - boxW - 20, px - boxW / 2));
    const by = Math.max(20, py - boxH - 80);
    const f = fontPath ? `fontfile=${fontPath}:` : '';
    const text = (jersey ? '#' + jersey + '  ' : '') + 'KICKER';
    return [
      `drawbox=x=${bx}:y=${by}:w=${boxW}:h=${boxH}:color=#22c55e@0.95:t=fill`,
      `drawtext=${f}text='${text}':x=${bx + 22}:y=${by + 22}:fontsize=44:fontcolor=#06210f`,
      // little tail line pointing toward the anchor
      `drawbox=x=${bx + boxW / 2 - 4}:y=${by + boxH}:w=8:h=${Math.max(20, py - by - boxH - 4)}:color=#22c55e@0.95:t=fill`
    ].join(',');
  }

  return { renderIntroCard, canvasToPngBlob, overlayFilter, identifierFilter };
})();
