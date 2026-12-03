/** How amounts, numbers and ids are written on the site. Imported by the tests: no path aliases in here. */

export function formatAda(value?: number) {
  const numberFormat = Intl.NumberFormat("en-US", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2,
  });
  if (value == null) {
    return "";
  }
  const formattedValue = numberFormat.format(value / 1000000);
  return `${formattedValue}\xa0₳`;
}

export function formatNumber(value?: number) {
  const numberFormat = Intl.NumberFormat("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  if (value == null) {
    return "";
  }
  return numberFormat.format(value);
}

export function shortenId(id: string, chars = 6) {
  return id.length > chars * 2 + 1 ? `${id.slice(0, chars)}…${id.slice(-chars)}` : id;
}

export function formatTokenAmount(value?: number, decimals = 0) {
  if (value == null) {
    return "";
  }
  const amount = decimals > 0 ? value / 10 ** decimals : value;
  return Intl.NumberFormat("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  }).format(amount);
}
