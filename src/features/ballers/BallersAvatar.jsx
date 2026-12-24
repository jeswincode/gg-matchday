import { cloudinaryImageUrl } from "../../lib/imageDelivery";

export default function BallersAvatar({ player, lazy = false }) {
  // Mobile avatars are small; Cloudinary uses the device DPR for sharp faces.
  const image = cloudinaryImageUrl(player.profileImage, 128);

  return <span className="ballers-player-avatar" aria-hidden="true">
    {player.name?.trim().charAt(0).toUpperCase() || "?"}
    {image && <img key={image} src={image} alt="" loading={lazy ? "lazy" : undefined} decoding="async"
      onLoad={event => { event.currentTarget.dataset.loaded = ""; }} />}
  </span>;
}
