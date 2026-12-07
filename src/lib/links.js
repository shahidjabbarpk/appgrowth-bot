// Play Store link with an install referrer, so Play Console shows installs per platform (free).
export function playLink(packageName, platform) {
  const referrer = encodeURIComponent(`utm_source=${platform}&utm_medium=social&utm_campaign=appgrowth`);
  return `https://play.google.com/store/apps/details?id=${packageName}&referrer=${referrer}`;
}
