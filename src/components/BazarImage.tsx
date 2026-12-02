import { useState, type ImgHTMLAttributes } from 'react';

const FALLBACK = 'data:image/svg+xml,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 320"><rect width="400" height="320" fill="#edf4f8"/><rect x="157" y="111" width="86" height="96" rx="23" fill="#dfedf5"/><g transform="translate(176 134) scale(2)" fill="none" stroke="#5d8199" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 8h14l1 12H4L5 8Zm4 0V6a3 3 0 0 1 6 0v2"/></g></svg>',
);

/** Avoid broken-image text or collapsed cards when a merchant's image is unavailable. */
export function BazarImage({ src, onError, ...props }: ImgHTMLAttributes<HTMLImageElement>) {
  const [failedSource, setFailedSource] = useState<string | undefined>();
  return <img decoding="async" {...props} src={!src || src === failedSource ? FALLBACK : src}
    onError={(event) => { setFailedSource(src); onError?.(event); }} />;
}
