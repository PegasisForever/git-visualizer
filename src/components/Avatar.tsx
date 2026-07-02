import { useState } from "react";

export function Avatar({ name, avatarUrl }: { name: string; avatarUrl: string | null }) {
  const [failed, setFailed] = useState(false);
  const initials = name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  const showImg = avatarUrl && !failed;
  return (
    <span className="ava" aria-hidden="true">
      {initials}
      {showImg && (
        <img src={avatarUrl} alt="" onError={() => setFailed(true)} />
      )}
    </span>
  );
}
