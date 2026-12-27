import { useState } from 'react';

export default function MemberAvatar({ name, url }) {
  const [failed, setFailed] = useState(null);
  return (
    <span className="social-avatar" aria-hidden="true">
      {url && url !== failed ? (
        <img src={url} alt="" referrerPolicy="no-referrer" onError={() => setFailed(url)} />
      ) : name.slice(0, 1).toUpperCase()}
    </span>
  );
}
