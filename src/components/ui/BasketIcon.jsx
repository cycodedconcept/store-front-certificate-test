import React from "react";

const BasketIcon = ({ width = 20, height = 20, ...props }) => (
  <svg
    viewBox="0 0 24 24"
    width={width}
    height={height}
    fill="none"
    stroke="currentColor"
    {...props}
  >
    <path
      d="M6 6h15l-2 9H8L6 6Zm0 0L5 3H2"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="9" cy="20" r="1.6" strokeWidth="2" />
    <circle cx="18" cy="20" r="1.6" strokeWidth="2" />
  </svg>
);

export default BasketIcon;
