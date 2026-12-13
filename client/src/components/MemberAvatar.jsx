export default function MemberAvatar({ name, url }) {
  return (
    <span className="social-avatar" aria-hidden="true">
      {url ? <img src={url} alt="" referrerPolicy="no-referrer" /> : name.slice(0, 1).toUpperCase()}
    </span>
  );
}
