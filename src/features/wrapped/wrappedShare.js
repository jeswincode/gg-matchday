function wrapLines(context, value, width, limit = 6) {
  const words = String(value || "").split(/\s+/);
  const lines = [];
  let line = "";
  for (const word of words) {
    const part = line ? line + " " + word : word;
    if (line && context.measureText(part).width > width) {
      lines.push(line);
      line = word;
      if (lines.length === limit) break;
    } else line = part;
  }
  if (line && lines.length < limit) lines.push(line);
  return lines;
}
function centerLines(context, value, width, y, lineHeight, limit) {
  for (const line of wrapLines(context, value, width, limit)) {
    context.fillText(line, 540, y, width);
    y += lineHeight;
  }
  return y;
}

export async function createWrappedShareCard({ year, communityName, playerName, slide, ballImage, preview = false }) {
  await document.fonts?.ready;
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not create a season card.");
  const background = ctx.createLinearGradient(0, 0, 1080, 1350);
  background.addColorStop(0, "#160e2c");
  background.addColorStop(.6, "#211338");
  background.addColorStop(1, "#0d0b14");
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, 1080, 1350);
  ctx.fillStyle = "#bc8aff";
  ctx.font = '800 54px "Ballers Display", system-ui, sans-serif';
  ctx.textAlign = "center";
  ctx.fillText("BALLERS WRAPPED.", 540, 105);
  ctx.font = '650 30px "Ballers Body", system-ui, sans-serif';
  ctx.fillStyle = "#ece6f6";
  const byline = slide.scope === "personal" && playerName
    ? playerName + " · " + communityName
    : communityName;
  ctx.fillText(String(year) + " · " + byline, 540, 162, 940);
  if (ballImage?.complete && ballImage.naturalWidth > 0) {
    ctx.globalAlpha = .28;
    ctx.drawImage(ballImage, 175, 220, 730, 730);
    ctx.globalAlpha = 1;
  }
  ctx.beginPath();
  for (const [index, point] of [[540, 230], [938, 445], [938, 875], [540, 1090], [142, 875], [142, 445]].entries()) {
    if (index === 0) ctx.moveTo(...point);
    else ctx.lineTo(...point);
  }
  ctx.closePath();
  ctx.fillStyle = "#f0edf4";
  ctx.fill();
  ctx.strokeStyle = "#9a58da";
  ctx.lineWidth = 5;
  ctx.stroke();

  ctx.fillStyle = "#5f2a91";
  ctx.font = '700 32px "Ballers Body", system-ui, sans-serif';
  let y = centerLines(ctx, slide.eyebrow, 650, 410, 43, 2);
  ctx.fillStyle = "#20142e";
  const compact = String(slide.value).length > 12;
  ctx.font = '800 ' + (compact ? 63 : 108) + 'px "Ballers Display", system-ui, sans-serif';
  y = centerLines(ctx, slide.value, 660, y + (compact ? 58 : 100), compact ? 67 : 105, 2);
  ctx.fillStyle = "#5f2a91";
  ctx.font = '800 42px "Ballers Display", system-ui, sans-serif';
  y = centerLines(ctx, slide.title, 620, y + 17, 50, 3);
  ctx.fillStyle = "#453850";
  ctx.font = '550 31px "Ballers Body", system-ui, sans-serif';
  centerLines(ctx, slide.detail, 620, y + 17, 38, Math.max(1, Math.min(4, Math.floor((1030 - y) / 38))));
  ctx.fillStyle = "#e4ccff";
  ctx.font = '700 28px "Ballers Body", system-ui, sans-serif';
  ctx.fillText(preview ? "ADMIN PREVIEW · PROVISIONAL" : "EVERY MATCH HAS A STORY", 540, 1240);
  const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Could not create a season card.");
  return new File([blob], "Ballers-Wrapped-" + year + (preview ? "-Preview" : "") + ".png", { type: "image/png" });
}

export function downloadWrappedCard(file) {
  const url = URL.createObjectURL(file);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = file.name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
