export default function BallersAvatar({ player, lazy = false }) {
  const image = player.profileImage;

  return <span className="ballers-player-avatar" aria-hidden="true">
    {player.name?.trim().charAt(0).toUpperCase() || "?"}
    {image && <img key={image} src={image} alt="" loading={lazy ? "lazy" : undefined} decoding="async"
      onLoad={event => { event.currentTarget.dataset.loaded = ""; }} />}
  </span>;
}
