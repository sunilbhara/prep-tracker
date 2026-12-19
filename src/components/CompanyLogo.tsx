import { useState } from 'react'
import { companyDomain } from '../lib/companyDomains'
import { Monogram } from './Monogram'

/** The company's own icon, on a light tile so dark marks stay visible. Falls back to initials. */
export function CompanyLogo({ name, size = 28 }: { name: string; size?: number }) {
  const domain = companyDomain(name)
  const [failed, setFailed] = useState(false)
  if (!domain || failed) return <Monogram name={name} size={size} />
  return (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[8px] bg-white"
      style={{ width: size, height: size }}
    >
      <img
        src={`https://www.google.com/s2/favicons?domain=${domain}&sz=64`}
        alt=""
        loading="lazy"
        decoding="async"
        width={size - 6}
        height={size - 6}
        onError={() => setFailed(true)}
        onLoad={(e) => e.currentTarget.naturalWidth <= 16 && setFailed(true)}
      />
    </span>
  )
}
