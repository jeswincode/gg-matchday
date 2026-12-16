import { projectCommunityFloor } from "./communityRoomProjection";

const fragments = [[-.57, -.47], [-.44, -.26], [.26, .44], [.47, .57]];
const flames = [[-.52, .66, 70], [-.37, 1, 0], [-.29, .5, 115], [.29, .5, 90], [.37, .94, 25], [.52, .7, 75]];

export default function PickerFlames({ room, playing }) {
  function point(offset) {
    const { x, y } = projectCommunityFloor(offset, room);
    return [room.width / 2 + x, y + 5];
  }

  return <svg className="bl-picker-flames" aria-hidden="true" focusable="false" data-playing={playing || undefined}>
    <g className="bl-flame-ring">
      {fragments.map(([start, end]) =>
        <path key={start} d={`M${point(start)} Q${point((start + end) / 2)} ${point(end)}`} />)}
    </g>
    {flames.map(([slot, size, delay]) =>
      <g key={slot} transform={`translate(${point(slot)}) scale(${size})`} fill="currentColor" shapeRendering="crispEdges">
        <path className="bl-flame-ember" d="M-6 0h12v1H-6zM-3-2h6v1h-6z" />
        <g className="bl-flame-rise" style={{ "--bl-flame-delay": delay + "ms" }}>
          <path d="M-5 0v-6h2v-5h2v4h2v-7h2v4h2v4h2V0z" />
          <path fill="var(--bl-ink)" opacity=".78" d="M-2 0v-4h2v-4h2v4h2V0z" />
        </g>
      </g>)}
  </svg>;
}
