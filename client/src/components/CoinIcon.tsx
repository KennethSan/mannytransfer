import type { FC } from "react";

interface CoinIconProps {
  symbol: "BTC" | "ETH";
  size?: number;
}

const CoinIcon: FC<CoinIconProps> = ({ symbol, size = 32 }) => {
  if (symbol === "ETH") {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        role="img"
        aria-label="Ethereum"
      >
        <circle cx="32" cy="32" r="32" fill="#202938" />
        <polygon
          points="32 6 19 32 32 39 45 32"
          fill="#8c8dfc"
        />
        <polygon
          points="32 45 19 36 32 58 45 36"
          fill="#6767f7"
        />
      </svg>
    );
  }

  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="Bitcoin">
      <circle cx="32" cy="32" r="32" fill="#f7931a" />
      <path
        d="M40 26c1.8-4.9-1.5-7.5-6.5-8.8l1.3-5.3-3.3-.8-1.2 5.1c-.9-.2-1.8-.4-2.7-.6l1.2-5.1-3.3-.8-1.3 5.3c-.7-.2-1.4-.3-2-.4l-4.6-1.1-.8 3.6s2.5.6 2.4.6c1.3.3 1.5 1.2 1.5 1.8l-1.5 6.2c.1 0 .2.1.3.1-.1 0-.3-.1-.3-.1l-2.1 8.7c-.2.5-.6 1.3-1.7 1-.1 0-2.4-.6-2.4-.6l-1.5 3.8 4.3 1.1c.8.2 1.7.4 2.5.6l-1.4 5.5 3.3.8 1.3-5.3c.9.2 1.8.4 2.7.6l-1.3 5.3 3.3.8 1.4-5.5c5.7 1.1 10 0.7 11.8-4.5 1.5-4.2-.1-6.6-3.1-8 2.2-.5 3.9-1.9 4.4-4.9zm-7.9 10.8c-1.1 4.2-8.7 1.9-11.2 1.3l2-8.2c2.5.6 10.3 1.6 9.2 6.9zm1.1-10.9c-1 3.9-7 1.9-9 1.4l1.9-7.5c2 .5 8.2 1.3 7.1 6.1z"
        fill="#fff"
      />
    </svg>
  );
};

export default CoinIcon;
