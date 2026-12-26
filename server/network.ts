/** The address that flood limits count by: a whole /64 for IPv6, where one line has as many addresses as it likes. */
export function network(ip: string): string {
  if (!ip.includes(':')) return ip;
  const [head = '', tail] = ip.toLowerCase().split('::'), a = head ? head.split(':') : [], b = tail ? tail.split(':') : [];
  const all = tail === undefined ? a : [...a, ...new Array<string>(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b];
  return all.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, '')).join(':');
}
