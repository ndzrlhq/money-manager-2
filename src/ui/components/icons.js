import ovoLogo from '../../assets/logos/ovo.svg';
import cashLogo from '../../assets/logos/cash.svg';

const SVG_PATHS = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
  moon: '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>',
  sync: '<path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/>',
  eye: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" y1="2" x2="22" y2="22"/>',
  wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
  bank: '<line x1="3" y1="22" x2="21" y2="22"/><line x1="6" y1="18" x2="6" y2="11"/><line x1="10" y1="18" x2="10" y2="11"/><line x1="14" y1="18" x2="14" y2="11"/><line x1="18" y1="18" x2="18" y2="11"/><polygon points="12 2 20 7 4 7"/>',
  card: '<rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/>',
  bill: '<path d="M14 2H6a2 2 0 0 0-2 2v16l3-2 3 2 3-2 3 2 3-2V4a2 2 0 0 0-2-2z"/><line x1="8" y1="9" x2="16" y2="9"/><line x1="8" y1="13" x2="13" y2="13"/>',
  expense: '<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>',
  income: '<path d="M12 19V5"/><path d="m5 12 7-7 7 7"/>',
  transfer: '<path d="M7 10h14l-4-4"/><path d="M17 14H3l4 4"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
  calc: '<rect x="4" y="2" width="16" height="20" rx="2"/><line x1="8" y1="6" x2="16" y2="6"/><path d="M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 19h.01M12 19h.01M16 19h.01"/>',
  cart: '<circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
  wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/>',
  tag: '<path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
  back: '<path d="M19 12H5"/><path d="m12 19-7-7 7-7"/>',
  chevronRight: '<path d="m9 18 6-6-6-6"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  chevronLeft: '<path d="m15 18-6-6 6-6"/>',
  plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  edit: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>',
  trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',
  home: '<path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6.5h-5V21H4a1 1 0 0 1-1-1z"/>',
  food: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2v0a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
  coffee: '<path d="M18 8h1a4 4 0 0 1 0 8h-1"/><path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z"/><line x1="6" y1="1" x2="6" y2="4"/><line x1="10" y1="1" x2="10" y2="4"/><line x1="14" y1="1" x2="14" y2="4"/>',
  car: '<path d="M14 16H9m10 0h3v-3.15a1 1 0 0 0-.84-.99L16 11l-2.7-3.6a1 1 0 0 0-.8-.4H5.24a2 2 0 0 0-1.8 1.1l-.8 1.63A6 6 0 0 0 2 12.42V16h2"/><circle cx="6.5" cy="16.5" r="2.5"/><circle cx="16.5" cy="16.5" r="2.5"/>',
  bolt: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
  wifi: '<path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/>',
  phone: '<rect x="5" y="2" width="14" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/>',
  heart: '<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>',
  repeat: '<polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  bag: '<path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/>',
  gift: '<polyline points="20 12 20 22 4 22 4 12"/><rect x="2" y="7" width="20" height="5"/><line x1="12" y1="22" x2="12" y2="7"/><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"/><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  briefcase: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
  plane: '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>',
  gamepad: '<line x1="6" y1="12" x2="10" y2="12"/><line x1="8" y1="10" x2="8" y2="14"/><line x1="15" y1="13" x2="15.01" y2="13"/><line x1="18" y1="11" x2="18.01" y2="11"/><rect x="2" y="6" width="20" height="12" rx="2"/>',
  cloud: '<path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  alert: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>',
  info: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>',
  help: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
  droplet: '<path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/>',
  rice: '<path d="M4 13a8 8 0 0 0 16 0H4z"/><path d="M7 13a5 5 0 0 1 10 0"/><path d="M12 4v2M9 5l1 2M15 5l-1 2"/>',
  apple: '<path d="M12 6.5c-2.5-2-6.5-.5-6.5 4.2 0 4.8 3.2 9.3 6.5 9.3s6.5-4.5 6.5-9.3c0-4.7-4-6.2-6.5-4.2z"/><path d="M12 6.5c0-2 1.2-3.5 3-3.5"/>',
  paw: '<circle cx="11" cy="4" r="2"/><circle cx="18" cy="8" r="2"/><circle cx="20" cy="16" r="2"/><path d="M9 10a5 5 0 0 1 5 5v3.5a3.5 3.5 0 0 1-6.84 1.045Q6.52 17.48 4.46 16.84A3.5 3.5 0 0 1 5.5 10Z"/>',
  sparkles: '<path d="M12 3l1.9 5.8L20 10.7l-6.1 1.9L12 18.5l-1.9-5.9L4 10.7l6.1-1.9z"/><path d="M19 3v4M17 5h4"/>',
  baby: '<circle cx="12" cy="12" r="9"/><path d="M9 10h.01M15 10h.01"/><path d="M9.5 15a3.5 3.5 0 0 0 5 0"/><path d="M12 3c-1 1.2-1 2.4 0 3"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  dumbbell: '<path d="M6.5 6.5v11M17.5 6.5v11M3 9v6M21 9v6M6.5 12h11"/>',
  piggy: '<path d="M19 5c-1.5 0-2.8 1.4-3 2-3.5-1.5-11-.3-11 5 0 1.8 0 3 2 4.5V20h4v-2h3v2h4v-4c1-.5 1.7-1 2-2h2v-4h-2c0-1-.5-1.5-1-2V5z"/><path d="M2 9v1c0 1.1.9 2 2 2h1"/>',
  trending: '<polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/>',
  shirt: '<path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z"/>',
  scale: '<line x1="12" y1="3" x2="12" y2="21"/><path d="M5 7h14"/><path d="M3 13l2-6 2 6a2.5 2.5 0 0 1-4 0z"/><path d="M17 13l2-6 2 6a2.5 2.5 0 0 1-4 0z"/>',
  x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
};

export function uiIcon(name, size = 18, className = '') {
  const path = SVG_PATHS[name] || SVG_PATHS.tag;
  const cls = className ? ' class="' + className + '"' : '';
  return (
    '<svg' +
    cls +
    ' width="' +
    size +
    '" height="' +
    size +
    '" viewBox="0 0 24 24" fill="none" ' +
    'stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    path +
    '</svg>'
  );
}

const LOCAL_LOGO_ASSETS = [
  { match: 'bca', src: 'data:image/webp;base64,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', alt: 'bca' },
  { match: 'bni', src: 'data:image/webp;base64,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', alt: 'bni' },
  { match: 'gopay', src: 'data:image/webp;base64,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', alt: 'gopay' },
  { match: 'shoppee', src: 'data:image/webp;base64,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', alt: 'shoppeepay' },
  { match: 'flazz', src: 'data:image/svg+xml;charset=utf-8,%3C%3Fxml%20version%3D%221.0%22%20encoding%3D%22UTF-8%22%3F%3E%20%3Csvg%20id%3D%22Layer_1%22%20data-name%3D%22Layer%201%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20950%20950%22%3E%20%3Cdefs%3E%20%3Cstyle%3E%20.cls-1%2C%20.cls-2%2C%20.cls-3%2C%20.cls-4%20%7B%20stroke-width%3A%200px%3B%20%7D%20.cls-1%2C%20.cls-2%2C%20.cls-4%20%7B%20fill-rule%3A%20evenodd%3B%20%7D%20.cls-1%2C%20.cls-3%20%7B%20fill%3A%20%23fff%3B%20%7D%20.cls-2%20%7B%20fill%3A%20%23f7a31c%3B%20%7D%20.cls-4%20%7B%20fill%3A%20%23005baa%3B%20%7D%20%3C%2Fstyle%3E%20%3C%2Fdefs%3E%20%3Cg%3E%20%3Crect%20class%3D%22cls-3%22%20x%3D%2278.48%22%20y%3D%22379.73%22%20width%3D%22793.72%22%20height%3D%22279.34%22%20rx%3D%2210.35%22%20ry%3D%2210.35%22%2F%3E%20%3Cpath%20class%3D%22cls-4%22%20d%3D%22M861.85%2C664.24H88.82c-8.56%2C0-15.52-6.96-15.52-15.52v-258.64c0-8.56%2C6.96-15.52%2C15.52-15.52h773.02c8.56%2C0%2C15.52%2C6.96%2C15.52%2C15.52v258.64c0%2C8.56-6.96%2C15.52-15.52%2C15.52h0ZM88.82%2C384.91h0c-2.85%2C0-5.17%2C2.32-5.17%2C5.17v258.64c0%2C2.85%2C2.32%2C5.17%2C5.17%2C5.17h773.02c2.85%2C0%2C5.17-2.32%2C5.17-5.17v-258.64c0-2.85-2.32-5.17-5.17-5.17H88.82Z%22%2F%3E%20%3C%2Fg%3E%20%3Cpath%20class%3D%22cls-1%22%20d%3D%22M553.05%2C320.01c-42.69-47.52-103.78-74.78-167.59-74.78s-124.9%2C27.26-167.59%2C74.78c-11.11%2C12.38-10.09%2C31.49%2C2.29%2C42.61%2C5.55%2C4.98%2C12.71%2C7.73%2C20.16%2C7.73%2C4.18%2C0%2C8.27-.89%2C12.03-2.52-3.5%2C5.66-5.06%2C12.26-4.35%2C18.99.85%2C8.02%2C4.77%2C15.22%2C11.02%2C20.28%2C5.35%2C4.34%2C12.09%2C6.72%2C18.98%2C6.72%2C4.77%2C0%2C9.37-1.13%2C13.5-3.2-.29.45-.6.88-.88%2C1.33-8.74%2C14.15-4.34%2C32.78%2C9.81%2C41.52%2C4.67%2C2.89%2C10.02%2C4.42%2C15.5%2C4.49l-50.84%2C112.55c-2.89%2C6.4-2.34%2C13.84%2C1.47%2C19.74%2C3.81%2C5.9%2C10.36%2C9.47%2C17.38%2C9.47h13.75l-37.49%2C76.22c-4.68%2C9.51-1.41%2C21.02%2C7.56%2C26.65%2C3.41%2C2.14%2C7.22%2C3.17%2C10.99%2C3.17%2C6.17%2C0%2C12.25-2.75%2C16.3-7.93l99.57-127.16c4.88-6.23%2C5.78-14.7%2C2.31-21.82-3.47-7.12-10.69-11.63-18.6-11.63h-8.37l57.35-96c.56.81%2C1.11%2C1.62%2C1.63%2C2.47%2C5.54%2C8.96%2C15.14%2C14.31%2C25.67%2C14.31%2C5.61%2C0%2C11.11-1.57%2C15.86-4.51%2C14.15-8.75%2C18.55-27.38%2C9.8-41.53-.28-.45-.59-.87-.87-1.32%2C4.13%2C2.07%2C8.72%2C3.2%2C13.5%2C3.2%2C6.89%2C0%2C13.63-2.39%2C18.97-6.71%2C6.27-5.07%2C10.19-12.28%2C11.04-20.3.71-6.73-.84-13.33-4.35-18.99%2C3.76%2C1.64%2C7.85%2C2.52%2C12.04%2C2.52%2C7.45%2C0%2C14.61-2.74%2C20.16-7.73%2C12.38-11.12%2C13.4-30.23%2C2.28-42.61Z%22%2F%3E%20%3Cpolygon%20class%3D%22cls-4%22%20points%3D%22139.11%20605.33%20183.94%20516.53%20252.05%20516.53%20261.53%20496.71%20193.42%20496.71%20223.6%20441.53%20316.7%20441.53%20316.7%20419.98%20211.53%20419.98%20116.69%20605.33%20139.11%20605.33%22%2F%3E%20%3Cpath%20class%3D%22cls-4%22%20d%3D%22M478.78%2C471.7c-42.53%2C20.69-78.74%2C73.28-78.74%2C105.75s32.19%2C53.45%2C81.61%2C14.08v13.79h24.14s.03-19.57.86-30.46c1.44-18.68%2C49.68-101.44%2C49.68-101.44%2C0%2C0-35.02-22.42-77.55-1.73h0ZM441.71%2C591.54h0c-41.81%2C0-2.59-69.4%2C20.26-89.66%2C22.85-20.26%2C61.44-27.34%2C64.37-18.1%2C2.87%2C9.05-7.97%2C31.55-13.65%2C41.96-5.82%2C10.66-29.17%2C65.81-70.98%2C65.81Z%22%2F%3E%20%3Cpolygon%20class%3D%22cls-4%22%20points%3D%22573.4%20490.45%20590.21%20468.9%20698.83%20468.9%20571.24%20585.5%20645.6%20585.5%20628.14%20605.55%20521.67%20605.55%20652.15%20490.7%20573.4%20490.45%22%2F%3E%20%3Cpolygon%20class%3D%22cls-4%22%20points%3D%22709.57%20490.45%20726.38%20468.9%20835.01%20468.9%20707.41%20585.5%20781.77%20585.5%20764.31%20605.55%20657.84%20605.55%20788.33%20490.7%20709.57%20490.45%22%2F%3E%20%3Cg%3E%20%3Cpolygon%20class%3D%22cls-2%22%20points%3D%22352.48%20431.31%20411.54%20431.31%20333.51%20561.91%20378.34%20561.91%20278.77%20689.08%20330.93%20583.04%20283.94%20583.04%20352.48%20431.31%22%2F%3E%20%3Cpath%20class%3D%22cls-4%22%20d%3D%22M454.63%2C441.31c-3.18%2C0-6.28-1.6-8.08-4.5-13.2-21.36-36.04-34.11-61.1-34.11s-47.9%2C12.75-61.1%2C34.11c-2.75%2C4.46-8.6%2C5.83-13.05%2C3.08-4.46-2.76-5.84-8.59-3.08-13.05%2C16.68-26.99%2C45.55-43.1%2C77.23-43.1s60.55%2C16.11%2C77.23%2C43.1c2.75%2C4.46%2C1.37%2C10.3-3.08%2C13.05-1.55.96-3.28%2C1.42-4.98%2C1.42Z%22%2F%3E%20%3Cpath%20class%3D%22cls-2%22%20d%3D%22M233.26%2C337.84c-3.5%2C3.9-3.18%2C9.89.72%2C13.39%2C3.9%2C3.5%2C9.9%2C3.18%2C13.39-.72%2C35.18-39.16%2C85.51-61.63%2C138.09-61.63v-18.97c-57.95%2C0-113.42%2C24.76-152.2%2C67.92Z%22%2F%3E%20%3Cpath%20class%3D%22cls-2%22%20d%3D%22M270.63%2C381.69c-3.3%2C4.07-2.67%2C10.04%2C1.41%2C13.34%2C4.07%2C3.29%2C10.04%2C2.67%2C13.34-1.41%2C24.59-30.39%2C61.07-47.82%2C100.08-47.82v-18.97c-44.76%2C0-86.62%2C20-114.82%2C54.86Z%22%2F%3E%20%3Cpath%20class%3D%22cls-4%22%20d%3D%22M523.54%2C350.52c1.87%2C2.08%2C4.46%2C3.15%2C7.06%2C3.15%2C2.26%2C0%2C4.52-.8%2C6.34-2.43%2C3.9-3.5%2C4.22-9.5.72-13.39-38.78-43.16-94.25-67.92-152.2-67.92v18.97c52.58%2C0%2C102.91%2C22.46%2C138.09%2C61.63Z%22%2F%3E%20%3Cpath%20class%3D%22cls-4%22%20d%3D%22M485.53%2C393.62c1.87%2C2.32%2C4.61%2C3.52%2C7.38%2C3.52%2C2.09%2C0%2C4.21-.69%2C5.96-2.11%2C4.07-3.29%2C4.7-9.26%2C1.41-13.34-28.21-34.86-70.06-54.86-114.82-54.86v18.97c39.01%2C0%2C75.49%2C17.43%2C100.08%2C47.82Z%22%2F%3E%20%3C%2Fg%3E%20%3C%2Fsvg%3E', alt: 'flazz' },
  { match: 'ovo', src: 'data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2077%2024%22%3E%20%3Ctitle%3E%20Logo_ovo_purple%20%3C%2Ftitle%3E%20%3Cpath%20d%3D%22M21.19%2C20.24a12.54%2C12.54%2C0%2C0%2C1-8.8%2C3.45%2C12.59%2C12.59%2C0%2C0%2C1-8.85-3.45%2C11.68%2C11.68%2C0%2C0%2C1%2C0-16.77A12.55%2C12.55%2C0%2C0%2C1%2C12.4%2C0a12.54%2C12.54%2C0%2C0%2C1%2C8.8%2C3.45%2C11.67%2C11.67%2C0%2C0%2C1%2C0%2C16.77M12.4%2C3.86a7.73%2C7.73%2C0%2C0%2C0-7.8%2C8%2C7.78%2C7.78%2C0%2C1%2C0%2C15.56%2C0%2C7.73%2C7.73%2C0%2C0%2C0-7.76-8m38-1.07L40.89%2C24l-.54-.1c-2.72-.49-3.27-1.17-4.54-3.93L28.68%2C4.44H26V.67H36.13V4.44H33.71l5.73%2C12.85L45%2C4.44H42V.67h8.4Zm23%2C17.45a13%2C13%2C0%2C0%2C1-17.64%2C0%2C11.68%2C11.68%2C0%2C0%2C1%2C0-16.77%2C13%2C13%2C0%2C0%2C1%2C17.64%2C0%2C11.65%2C11.65%2C0%2C0%2C1%2C0%2C16.77M64.65%2C3.86a7.74%2C7.74%2C0%2C0%2C0-7.81%2C8%2C7.78%2C7.78%2C0%2C1%2C0%2C15.56%2C0%2C7.72%2C7.72%2C0%2C0%2C0-7.75-8%22%20fill%3D%22%234b2489%22%20fill-rule%3D%22evenodd%22%2F%3E%20%3C%2Fsvg%3E', alt: 'ovo' },
  { match: 'tapcash', label: 'TapCash', bg: '#F15A23', fg: '#FFFFFF' },
  { match: 'cash', src: cashLogo, alt: 'Cash' },
  { match: 'tunai', src: cashLogo, alt: 'Tunai' },
  { match: 'kas', src: cashLogo, alt: 'Kas' },
];

export function getAccountLogoHtml(namaAkun = '', jenisAkun = '', size = 36) {
  const key = String(namaAkun).toLowerCase();
  const found = LOCAL_LOGO_ASSETS.find((item) => key.includes(item.match));

  if (found?.src) {
    return (
      '<span class="neo-account-logo-badge" style="width:' +
      size +
      'px;height:' +
      size +
      'px;">' +
      '<img src="' +
      found.src +
      '" alt="' +
      found.alt +
      '" class="neo-account-logo-img" />' +
      '</span>'
    );
  }

  if (found?.label) {
    const fontSize = found.label.length >= 5 ? '8px' : found.label.length >= 4 ? '9px' : '10px';
    return (
      '<span style="display:inline-flex;align-items:center;justify-content:center;box-shadow:var(--neo-raised-sm);border:var(--surface-border);' +
      'width:' +
      size +
      'px;height:' +
      size +
      'px;border-radius:11px;' +
      'background:' +
      found.bg +
      ';color:' +
      found.fg +
      ';font-size:' +
      fontSize +
      ';font-weight:800;letter-spacing:0.2px;flex-shrink:0;">' +
      found.label +
      '</span>'
    );
  }

  const fallback =
    jenisAkun === 'Rekening' || jenisAkun === 'Tabungan'
      ? 'bank'
      : jenisAkun === 'Tunai'
      ? 'wallet'
      : 'card';
  return (
    '<span class="squircle-icon" style="width:' +
    size +
    'px;height:' +
    size +
    'px;">' +
    uiIcon(fallback, Math.round(size * 0.5)) +
    '</span>'
  );
}

export function getCategoryIconName(namaKategori = '', tipe = '') {
  const k = String(namaKategori).toLowerCase();
  if (k.includes('penyesuaian saldo')) return 'scale';
  if (tipe === 'Transfer' || k.includes('transfer')) return 'transfer';
  if (k.includes('tabung') || k.includes('saving') || k.includes('darurat')) return 'piggy';
  if (k.includes('invest') || k.includes('reksa') || k.includes('saham') || k.includes('emas')) return 'trending';
  if (k.includes('gaji') || k.includes('bonus') || k.includes('freelance') || k.includes('usaha')) return 'briefcase';
  if (tipe === 'Pemasukkan' || k.includes('pemasukkan') || k.includes('dividen') || k.includes('bunga')) return 'income';
  if (k.includes('peliharaan') || k.includes('kucing') || k.includes('pet') || k.includes('hewan')) return 'paw';
  if (k.includes('galon') || k.includes('air minum') || k.includes('pdam') || k.includes('air')) return 'droplet';
  if (k.includes('beras') || k.includes('sembako') || k.includes('pokok')) return 'rice';
  if (k.includes('buah') || k.includes('sayur') || k.includes('bumbu')) return 'apple';
  if (k.includes('kopi') || k.includes('cafe') || k.includes('minum')) return 'coffee';
  if (k.includes('makan') || k.includes('dapur') || k.includes('masak') || k.includes('jajan') || k.includes('snack') || k.includes('lauk')) return 'food';
  if (k.includes('transport') || k.includes('bensin') || k.includes('motor') || k.includes('mobil') || k.includes('parkir') || k.includes('tol') || k.includes('ojek') || k.includes('grab') || k.includes('gojek')) return 'car';
  if (k.includes('libur') || k.includes('travel') || k.includes('hotel') || k.includes('tiket') || k.includes('pesawat')) return 'plane';
  if (k.includes('anak') || k.includes('bayi') || k.includes('popok') || k.includes('susu')) return 'baby';
  if (k.includes('orang tua') || k.includes('ortu') || k.includes('keluarga')) return 'users';
  if (k.includes('skincare') || k.includes('kecantikan') || k.includes('kosmetik') || k.includes('grooming') || k.includes('salon') || k.includes('cukur')) return 'sparkles';
  if (k.includes('olahraga') || k.includes('gym') || k.includes('fitness')) return 'dumbbell';
  if (k.includes('baju') || k.includes('pakaian') || k.includes('laundry') || k.includes('fashion')) return 'shirt';
  if (k.includes('rumah') || k.includes('sewa') || k.includes('kontrak') || k.includes('kos')) return 'home';
  if (k.includes('wifi') || k.includes('internet') || k.includes('indihome') || k.includes('biznet')) return 'wifi';
  if (k.includes('pulsa') || k.includes('paket data') || k.includes('hp') || k.includes('telepon')) return 'phone';
  if (k.includes('listrik') || k.includes('pln') || k.includes('token') || k.includes('gas')) return 'bolt';
  if (k.includes('kesehatan') || k.includes('obat') || k.includes('dokter') || k.includes('bpjs') || k.includes('asuransi') || k.includes('klinik')) return 'heart';
  if (k.includes('cicil') || k.includes('later') || k.includes('pinjam') || k.includes('kredivo') || k.includes('yup') || k.includes('kredit') || k.includes('kpr')) return 'bill';
  if (k.includes('subs') || k.includes('langganan') || k.includes('netflix') || k.includes('spotify') || k.includes('youtube')) return 'repeat';
  if (k.includes('game') || k.includes('hiburan') || k.includes('nonton') || k.includes('bioskop') || k.includes('hobi') || k.includes('happiness')) return 'gamepad';
  if (k.includes('pajak') || k.includes('admin') || k.includes('biaya') || k.includes('iuran')) return 'shield';
  if (k.includes('hadiah') || k.includes('kado') || k.includes('sedekah') || k.includes('zakat') || k.includes('infaq') || k.includes('donasi')) return 'gift';
  if (k.includes('pendidikan') || k.includes('sekolah') || k.includes('kursus') || k.includes('buku')) return 'book';
  if (k.includes('belanja') || k.includes('kebutuhan') || k.includes('grocer') || k.includes('rumah tangga')) return 'bag';
  if (k.includes('maintenance') || k.includes('servis') || k.includes('oli') || k.includes('perawatan')) return 'wrench';
  return 'tag';
}

export function getCategoryIconHtml(namaKategori = '', tipe = '', size = 34) {
  const iconName = getCategoryIconName(namaKategori, tipe);
  const color =
    tipe === 'Pemasukkan'
      ? 'var(--income-text)'
      : tipe === 'Transfer'
      ? 'var(--transfer-text)'
      : tipe === 'Cicilan'
      ? 'var(--brand-amber)'
      : 'var(--text-primary)';
  return (
    '<span class="squircle-icon" style="width:' +
    size +
    'px;height:' +
    size +
    'px;color:' +
    color +
    ';">' +
    uiIcon(iconName, Math.round(size * 0.5)) +
    '</span>'
  );
}

export const HERO_ICONS = {
  ALL: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/></svg>',
  Rekening: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="3" y1="22" x2="21" y2="22"/><line x1="6" y1="18" x2="6" y2="11"/><line x1="10" y1="18" x2="10" y2="11"/><line x1="14" y1="18" x2="14" y2="11"/><line x1="18" y1="18" x2="18" y2="11"/><polygon points="12 2 20 7 4 7 12 2"/></svg>',
  Tunai: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/></svg>',
  'E-Wallet': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="2" width="14" height="20" rx="2.5"/><path d="M12 18h.01"/><path d="M9.5 8.5a3.5 3.5 0 0 1 5 0"/><path d="M11 10.5a1.5 1.5 0 0 1 2 0"/></svg>',
  Lainnya: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="2.5"/><line x1="2" y1="10" x2="22" y2="10"/><line x1="6" y1="15" x2="10" y2="15"/></svg>',
};

export const QA_ICONS = {
  out: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7"/><path d="M8 7h9v9"/></svg>',
  in: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M17 7 7 17"/><path d="M16 17H7V8"/></svg>',
  trf: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m17 3 4 4-4 4"/><path d="M3 7h18"/><path d="m7 21-4-4 4-4"/><path d="M21 17H3"/></svg>',
};