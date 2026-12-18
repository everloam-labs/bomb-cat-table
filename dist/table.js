/* 喵局 · 炸弹夜市  |  A single local table, no network or accounts. */
(()=>{'use strict';
const {C,keys,cats,combos,match,classify,needsTarget,name,count,game,suggestion,interval}=NightMarket;
const $=id=>document.getElementById(id), hand=$('hand'), sheet=$('sheet'), paper=$('paper');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const openingApi=globalThis.MiaoOpening||window.MiaoOpening;
const STARTING=NightMarket.startingHandSize||4;
const ruleRef='https://cdn.shopify.com/s/files/1/0345/9180/1483/files/EKG-PPV_V6-4_Instructions_04APR2025_WebCompressed.pdf?v=1743819359';
const icons={
 cat_fish:'<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M8 1.5h8l4.2 4.9-4.1 15.8H8L3.8 6.4L8 1.5Zm3 5v3H8.3v2H11v5h2v-5h2.7v-2H13v-3Z"/>',
 cat_leaf:'<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M4 2h15a2 2 0 0 1 2 2v13h-1.6L18 21l-3.7-2.1L11 21l-3.1-2.1L4 21V2Zm3 4v2h11V6H7Zm0 4v2h11v-2H7Zm0 4v2h7v-2H7Z"/>',
 cat_soda:'<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M4 4h16l3 4-2.7 8-4.4 2.1-3.9-2.4-3.9 2.4L3.7 16 1 8l3-4Zm2 4.2L7 13l3.5-1.4V8.2H6Zm7.5 0v3.4l3.5 1.4 1-4.8h-4.5ZM10 20h4v1.7h-4z"/>',
 cat_ramen:'<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M7.3 2.2 14 1v8.2l-6.7 1.9V2.2ZM5.2 12.5 16 9.7l.8 3.2L6 15.5l-.8-3Zm1.4 4.3 10.9-2.6 2 7-10.9 2.5-2-6.9Z"/>',
 cat_moon:'<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M17.5 4.2a8.7 8.7 0 1 0 .7 15.2c-4.9.7-9-2.4-9.7-6.7-.6-4 1.9-7.6 6-8.7l3 .2Zm2.1-2.5.7 1.7 1.7.7-1.7.7-.7 1.7-.7-1.7-1.7-.7 1.7-.7.7-1.7Z"/>',
 skip:'<path d="M18 4v16M5 5l10 7-10 7Z" stroke-width="2.6" fill="currentColor"/>',
 target:'<circle cx="12" cy="12" r="8"/><path d="M12 1v6M1 12h6M12 17v6M17 12h6"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/>',
 mix:'<path d="M2 6h4c4 0 7 12 12 12h4m-3-3 3 3-3 3M2 18h4c2 0 3-1 4-3M14 9q2-3 4-3h4m-3-3 3 3-3 3"/>',
 order:'<path d="M2 5h8M2 12h5M2 19h8M14 6l3-3 3 3M17 3v18M14 18l3 3 3-3"/>',
 magic:'<path d="M10 2q0 10-8 10 8 0 8 10 1-10 8-10-7 0-8-10Zm9 0v6m-3-3h6"/>',
 
 cards:'<path d="m6 5-3 1.5 3 14.5 4-1M8 3l12-1 1 16-12 1Z"/><path d="m14 7 2 3-2 3-2-3z"/>',
 grid:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
 moon:'<path d="M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12Z"/><path d="M17 3v6m-3-3h6"/>',
 attack:'<path d="M14 2 3 14h8l-1 8 11-13h-8z"/>',
 fuse:'<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M11 1c5 2 7 5 7 9l2-2c5 7 0 15-8 15C3 23-1 13 6 7l1 4c4-3 5-6 4-10zm1 10c0 4-4 5-4 8 0 4 8 4 8-1 0-2-1-5-4-7z"/>',
 shears:'<g stroke-width="2.7"><circle cx="6" cy="17.8" r="3.6"/><circle cx="18" cy="17.8" r="3.6"/><path d="M8.4 15.2 20 2M15.6 15.2 4 2"/></g>',
 stop:'<path stroke-width="5" d="M5 5 19 19M19 5 5 19"/>',
 guard:'<path d="m12 2 8 3v6q0 7-8 11-8-4-8-11V5Z"/><path d="m8 11 3 3 5-6"/>',
 plus:'<path d="M12 4v16M4 12h16"/>', chevron:'<path d="m6 9 6 6 6-6"/>',
 history:'<path d="M3 12a9 9 0 1 0 2-6L2 9m0-5v5h5M12 7v5l4 2"/>',
 danger:'<circle cx="10" cy="14" r="7.5"/><path d="m13 7 1-3 3 1m2-1 2-2m-2 5 3 1M16 2l-1-1"/>',
 sound:'<path d="M12 3 6 8H3v8h3l6 5zM16 8q4 4 0 8m2-11q7 7 0 14"/>',
 silent:'<path d="M12 3 6 8H3v8h3l6 5zM16 9l6 6m0-6-6 6"/>',
 close:'<path d="M5 5l14 14m0-14L5 19"/>',
 info:'<circle cx="10" cy="10" r="7"/><path d="M15 15l6 6m-14-11h6m-3-3v6"/>',
 check:'<path d="m4 12 5 5L20 6"/>',
 bulb:'<path d="M8 17q0-2-2-4a7.5 7.5 0 1 1 12 0q-2 2-2 4zm2 4h4m-2-4v-6l3-2M9 9l3 2"/>',
 paw:'<path d="M6 20c-4-3 2-10 6-10s10 7 6 10c-2 1-4-1-6-1s-4 2-6 1Z"/><ellipse cx="4" cy="9" rx="1.6" ry="2.1"/><ellipse cx="9" cy="5" rx="1.6" ry="2.1"/><ellipse cx="15" cy="5" rx="1.6" ry="2.1"/><ellipse cx="20" cy="9" rx="1.6" ry="2.1"/>',
 cup:'<path d="M6 3h12v6c0 11-12 11-12 0zM6 5H2q0 7 5 7m11-7h4q0 7-5 7m-5 5v4m-4 0h8"/>',
 hand:'<path d="M7 11V4a1.8 1.8 0 0 1 3.6 0v6-4a1.8 1.8 0 0 1 3.6 0v4-2a1.8 1.8 0 0 1 3.6 0v3-1a1.8 1.8 0 0 1 3.6 0v4A8 8 0 0 1 7 19l-5-6a2 2 0 0 1 3-2l2 2Z"/>',
 eye:'<path d="M2 12q10-15 20 0-10 15-20 0Z"/><circle cx="12" cy="12" r="3"/>',
 draw:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M12 7v10m-4-4 4 4 4-4"/>',
 play:'<path d="M12 18V4M6 10l6-6 6 6m-14 7v4h16v-4"/>'
};
const icon=k=>'<svg class="icon" aria-hidden="true" viewBox="0 0 24 24">'+icons[k]+'</svg>';
// BEGIN ESSENTIAL ART (generated)
const essentialArt=Object.freeze({"17":"data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNDAgMjQwIiBmaWxsPSJub25lIiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiPjxkZWZzPjxwYXR0ZXJuIGlkPSJkb3RzIiB3aWR0aD0iNi41IiBoZWlnaHQ9IjYuNSIgcGF0dGVyblVuaXRzPSJ1c2VyU3BhY2VPblVzZSIgcGF0dGVyblRyYW5zZm9ybT0icm90YXRlKDI0KSI+PGNpcmNsZSBjeD0iMy4yNSIgY3k9IjMuMjUiIHI9IjEuNTUiIGZpbGw9IiMxNzE4MmIiIG9wYWNpdHk9Ii4zMyIvPjwvcGF0dGVybj48cGF0dGVybiBpZD0icGFwZXIiIHdpZHRoPSIxMyIgaGVpZ2h0PSIxMSIgcGF0dGVyblVuaXRzPSJ1c2VyU3BhY2VPblVzZSIgcGF0dGVyblRyYW5zZm9ybT0icm90YXRlKDE3KSI+PHBhdGggZD0iTTEgMWgxLjI1di43SDF6TTcgOWguNXYxSDd6TTkgNGgxLjJ2LjlIOXoiIGZpbGw9IiNmZmZiZTkiIG9wYWNpdHk9Ii4xNyIvPjxwYXRoIGQ9Ik0xIDdoMXYuN0gxek00IDJoLjd2MUg0ek04IDNoLjh2MUg4eiIgZmlsbD0iIzE3MTgyYiIgb3BhY2l0eT0iLjA5Ii8+PC9wYXR0ZXJuPjwvZGVmcz48cmVjdCB4PSIwIiB5PSIwIiB3aWR0aD0iMjQwIiBoZWlnaHQ9IjI0MCIgcng9IjAiIGZpbGw9IiMxMzM5NDIiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIwIj48L3JlY3Q+PGVsbGlwc2UgY3g9IjEyMiIgY3k9IjExMiIgcng9Ijk1IiByeT0iOTUiIGZpbGw9IiMyMTZjNjgiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIwIj48L2VsbGlwc2U+PGcgdHJhbnNmb3JtPSIiIG9wYWNpdHk9IjAuNDYiPjxlbGxpcHNlIGN4PSIxMjIiIGN5PSIxMTIiIHJ4PSI5NSIgcnk9Ijk1IiBmaWxsPSJ1cmwoI2RvdHMpIiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iMCI+PC9lbGxpcHNlPjwvZz48ZyB0cmFuc2Zvcm09IiIgb3BhY2l0eT0iMC43OCI+PHBhdGggZD0iTS01IDE0NSBRMzIgMTA0IDc4IDE3NSBRMTEwIDIxNiAxOTkgMTQ1IFEyNDYgMTA5IDI2NCAxMzUgVjI2MEgtNVoiIGZpbGw9InVybCgjZG90cykiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIwIj48L3BhdGg+PC9nPjxnIHRyYW5zZm9ybT0iIiBvcGFjaXR5PSIwLjkiPjxlbGxpcHNlIGN4PSIyMzYiIGN5PSIyOSIgcng9IjM5IiByeT0iMzkiIGZpbGw9InVybCgjZG90cykiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIwIj48L2VsbGlwc2U+PGVsbGlwc2UgY3g9IjAiIGN5PSIyMiIgcng9IjMwIiByeT0iMzAiIGZpbGw9InVybCgjZG90cykiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIwIj48L2VsbGlwc2U+PC9nPjxlbGxpcHNlIGN4PSIxMjIiIGN5PSIxMTIiIHJ4PSI5MSIgcnk9IjkxIiBmaWxsPSJub25lIiBzdHJva2U9IiNmZmNjMzUiIHN0cm9rZS13aWR0aD0iNCI+PC9lbGxpcHNlPjxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDEyMiAxODgpIHJvdGF0ZSgwKSBzY2FsZSgxLjIyKSIgPjxwYXRoIGQ9Ik0tMzAgLTI3IFEtNTcgMiAtNDcgMzVRLTI3IDU5IDMwIDQ4UTU2IDM0IDQ2IDlMMjkgLTI4WiIgZmlsbD0iIzI5Mjk0MiIgc3Ryb2tlPSIjMTcxODJiIiBzdHJva2Utd2lkdGg9IjUiPjwvcGF0aD48cGF0aCBkPSJNLTI2IC0xOFEtNDIgMjIgLTE2IDQzUTI2IDUxIDIzIDI1TDIwIC0xOVoiIGZpbGw9IiNmZmY0ZDQiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIwIj48L3BhdGg+PHBhdGggZD0iTS0zOSAtMThRLTUgMCAzOCAtMTZMMzkgLTZRMTAgMTMgLTQwIC02WiIgZmlsbD0iI2Y0NDk0YiIgc3Ryb2tlPSIjMTcxODJiIiBzdHJva2Utd2lkdGg9IjMiPjwvcGF0aD48ZWxsaXBzZSBjeD0iMSIgY3k9IjAiIHJ4PSI4IiByeT0iOCIgZmlsbD0iI2ZmY2MzNSIgc3Ryb2tlPSIjMTcxODJiIiBzdHJva2Utd2lkdGg9IjIuNiI+PC9lbGxpcHNlPjxwYXRoIGQ9Ik0tMiAxSDQiIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIyIj48L3BhdGg+PC9nPjxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDEyMCAxMTMpIHJvdGF0ZSgwKSBzY2FsZSgxLjMpIiA+PHBhdGggZD0iTS01MyAtMTIgUS02MCAtMzUgLTQ5IC02MVEtMzEgLTU0IC0xOCAtMzcgUTEgLTQxIDE5IC0zNiBRNDEgLTU2IDUxIC01OCBRNTkgLTM0IDUzIC0xMCBRNjUgMyA1NiAyMSBRNDMgNDMgMCA0MyBRLTQwIDQzIC01NSAyNCBRLTY2IDkgLTUzIC0xMloiIGZpbGw9IiMyOTI5NDIiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSI1LjUiPjwvcGF0aD48cGF0aCBkPSJNLTU4IDZRLTMzIDM0IDE0IDMwUTUwIDI3IDU3IDRRNTkgMzQgMTcgNDBRLTQ4IDQ5IC01OCA2IiBmaWxsPSIjNTA1MzZiIiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iMCI+PC9wYXRoPjxwYXRoIGQ9Ik0yNCAtMzNMNDggLTUwUTUxIC0zMCA0NiAtMTggUTM3IC0yOSAyNCAtMzNaIiBmaWxsPSIjZTVhMWE1IiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iMi4zIj48L3BhdGg+PGcgdHJhbnNmb3JtPSJzY2FsZSgtMSAxKSIgPjxwYXRoIGQ9Ik0yNCAtMzNMNDggLTUwUTUxIC0zMCA0NiAtMTggUTM3IC0yOSAyNCAtMzNaIiBmaWxsPSIjZTVhMWE1IiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iMi4zIj48L3BhdGg+PC9nPjxwYXRoIGQ9Ik01MyAtNUwzOSAtMUw1NCA0Wk01MSAxMEw0MCAxMkw0OSAxOFoiIGZpbGw9IiM1MDUzNmIiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIwIj48L3BhdGg+PGcgdHJhbnNmb3JtPSJzY2FsZSgtMSAxKSIgPjxwYXRoIGQ9Ik01MyAtNUwzOSAtMUw1NCA0Wk01MSAxMEw0MCAxMkw0OSAxOFoiIGZpbGw9IiM1MDUzNmIiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIwIj48L3BhdGg+PC9nPjxwYXRoIGQ9Ik0tMzMgMjJRLTMzIDYgLTEyIDhMMCAxTDEyIDhRMzMgNiAzMyAyMlEzMCAzOSAwIDM5US0zMSAzOSAtMzMgMjJaIiBmaWxsPSIjZmZmNGQ0IiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iMCI+PC9wYXRoPjxwYXRoIGQ9Ik03IC0xOVEyMCAtMjggMjggLTIyTDExIC0xNVoiIGZpbGw9IiM1MDUzNmIiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIwIj48L3BhdGg+PGcgdHJhbnNmb3JtPSJzY2FsZSgtMSAxKSIgPjxwYXRoIGQ9Ik03IC0xOVEyMCAtMjggMjggLTIyTDExIC0xNVoiIGZpbGw9IiM1MDUzNmIiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIwIj48L3BhdGg+PC9nPjxlbGxpcHNlIGN4PSIyMCIgY3k9Ii0xIiByeD0iMTQuNSIgcnk9IjE2LjQiIGZpbGw9IiNmZmNjMzUiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIzLjciPjwvZWxsaXBzZT48ZWxsaXBzZSBjeD0iMTciIGN5PSItMSIgcng9IjYuNiIgcnk9IjExIiBmaWxsPSIjMTcxODJiIiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iMCI+PC9lbGxpcHNlPjxlbGxpcHNlIGN4PSIxOSIgY3k9Ii02IiByeD0iMi4zIiByeT0iMi4zIiBmaWxsPSIjZmZmZGYwIiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iMCI+PC9lbGxpcHNlPjxnIHRyYW5zZm9ybT0ic2NhbGUoLTEgMSkiID48ZWxsaXBzZSBjeD0iMjAiIGN5PSItMSIgcng9IjE0LjUiIHJ5PSIxNi40IiBmaWxsPSIjZmZjYzM1IiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iMy43Ij48L2VsbGlwc2U+PGVsbGlwc2UgY3g9IjIyIiBjeT0iLTEiIHJ4PSI2LjYiIHJ5PSIxMSIgZmlsbD0iIzE3MTgyYiIgc3Ryb2tlPSIjMTcxODJiIiBzdHJva2Utd2lkdGg9IjAiPjwvZWxsaXBzZT48ZWxsaXBzZSBjeD0iMTkiIGN5PSItNiIgcng9IjIuMyIgcnk9IjIuMyIgZmlsbD0iI2ZmZmRmMCIgc3Ryb2tlPSIjMTcxODJiIiBzdHJva2Utd2lkdGg9IjAiPjwvZWxsaXBzZT48L2c+PGVsbGlwc2UgY3g9IjM2IiBjeT0iMTUiIHJ4PSI3IiByeT0iMy40IiBmaWxsPSIjZmY5OGE5IiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iMCI+PC9lbGxpcHNlPjxwYXRoIGQ9Ik00OCA4TDY1IDRNNDggMTVMNjYgMTgiIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIyLjgiPjwvcGF0aD48ZyB0cmFuc2Zvcm09InNjYWxlKC0xIDEpIiA+PGVsbGlwc2UgY3g9IjM2IiBjeT0iMTUiIHJ4PSI3IiByeT0iMy40IiBmaWxsPSIjZmY5OGE5IiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iMCI+PC9lbGxpcHNlPjxwYXRoIGQ9Ik00OCA4TDY1IDRNNDggMTVMNjYgMTgiIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIyLjgiPjwvcGF0aD48L2c+PHBhdGggZD0iTS01IDlRMCA2IDUgOUwwIDE0WiIgZmlsbD0iI2Y0NDk0YiIgc3Ryb2tlPSIjMTcxODJiIiBzdHJva2Utd2lkdGg9IjIuNCI+PC9wYXRoPjxwYXRoIGQ9Ik0wIDE0US0xIDIzIC0xMCAyMlEtMTcgMjIgLTE3IDE4IiBmaWxsPSJub25lIiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iMy4yIj48L3BhdGg+PGcgdHJhbnNmb3JtPSJzY2FsZSgtMSAxKSIgPjxwYXRoIGQ9Ik0wIDE0US0xIDIzIC0xMCAyMlEtMTcgMjIgLTE3IDE4IiBmaWxsPSJub25lIiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iMy4yIj48L3BhdGg+PC9nPjxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDAgLTI2KSByb3RhdGUoLTIyKSBzY2FsZSgwLjExNykiID48cGF0aCBkPSJNMTggLTc3QTc4IDc4IDAgMSAwIDcxIDI4UTI0IDQ3IC02IDE0US00NSAtMzIgMTggLTc3WiIgZmlsbD0iI2ZmY2MzNSIgc3Ryb2tlPSIjMTcxODJiIiBzdHJva2Utd2lkdGg9IjUiPjwvcGF0aD48cGF0aCBkPSJNLTQyIC00N1EtMTA2IDY3IDQ3IDYzUS00NCAxMDYgLTczIDI4US04NCAtNyAtNDIgLTQ3IiBmaWxsPSJ1cmwoI2RvdHMpIiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iMCI+PC9wYXRoPjwvZz48L2c+PGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoNTYgMTg0KSByb3RhdGUoLTIwKSBzY2FsZSgxLjEzKSIgPjxwYXRoIGQ9Ik0tOSAxM1EtMjcgNCAtMTggLThRLTE1IC0xNiAtOCAtMTRRMCAtMjMgNyAtMTRRMjEgLTE3IDIxIC0zUTIzIDEzIDYgMTZaIiBmaWxsPSIjMjkyOTQyIiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iNC40Ij48L3BhdGg+PHBhdGggZD0iTS0xNSA2UTUgMTYgMTkgMFExNyAxNiA1IDE0TC02IDEyWiIgZmlsbD0iIzUwNTM2YiIgc3Ryb2tlPSIjMTcxODJiIiBzdHJva2Utd2lkdGg9IjAiPjwvcGF0aD48ZWxsaXBzZSBjeD0iLTEiIGN5PSI0IiByeD0iOCIgcnk9IjUiIGZpbGw9IiNmZjk4YTkiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIwIj48L2VsbGlwc2U+PGVsbGlwc2UgY3g9Ii0xMiIgY3k9Ii00IiByeD0iMyIgcnk9IjMiIGZpbGw9IiNmZjk4YTkiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIwIj48L2VsbGlwc2U+PGVsbGlwc2UgY3g9Ii0yIiBjeT0iLTkiIHJ4PSIzLjMiIHJ5PSIzLjMiIGZpbGw9IiNmZjk4YTkiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIwIj48L2VsbGlwc2U+PGVsbGlwc2UgY3g9IjkiIGN5PSItNSIgcng9IjMiIHJ5PSIzIiBmaWxsPSIjZmY5OGE5IiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iMCI+PC9lbGxpcHNlPjwvZz48ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSgxODMgMTg0KSByb3RhdGUoMjEpIHNjYWxlKDEuMTMpIiA+PHBhdGggZD0iTS05IDEzUS0yNyA0IC0xOCAtOFEtMTUgLTE2IC04IC0xNFEwIC0yMyA3IC0xNFEyMSAtMTcgMjEgLTNRMjMgMTMgNiAxNloiIGZpbGw9IiMyOTI5NDIiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSI0LjQiPjwvcGF0aD48cGF0aCBkPSJNLTE1IDZRNSAxNiAxOSAwUTE3IDE2IDUgMTRMLTYgMTJaIiBmaWxsPSIjNTA1MzZiIiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iMCI+PC9wYXRoPjxlbGxpcHNlIGN4PSItMSIgY3k9IjQiIHJ4PSI4IiByeT0iNSIgZmlsbD0iI2ZmOThhOSIgc3Ryb2tlPSIjMTcxODJiIiBzdHJva2Utd2lkdGg9IjAiPjwvZWxsaXBzZT48ZWxsaXBzZSBjeD0iLTEyIiBjeT0iLTQiIHJ4PSIzIiByeT0iMyIgZmlsbD0iI2ZmOThhOSIgc3Ryb2tlPSIjMTcxODJiIiBzdHJva2Utd2lkdGg9IjAiPjwvZWxsaXBzZT48ZWxsaXBzZSBjeD0iLTIiIGN5PSItOSIgcng9IjMuMyIgcnk9IjMuMyIgZmlsbD0iI2ZmOThhOSIgc3Ryb2tlPSIjMTcxODJiIiBzdHJva2Utd2lkdGg9IjAiPjwvZWxsaXBzZT48ZWxsaXBzZSBjeD0iOSIgY3k9Ii01IiByeD0iMyIgcnk9IjMiIGZpbGw9IiNmZjk4YTkiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIwIj48L2VsbGlwc2U+PC9nPjxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDM1IDU2KSByb3RhdGUoMSkgc2NhbGUoMC41OCkiID48cGF0aCBkPSJNLTE2IC00TC01IC03TC0xIC0xOEw1IC03TDE3IC01TDkgNEwxMSAxN0wwIDEwTC0xMiAxNkwtOSA0WiIgZmlsbD0iI2ZmY2MzNSIgc3Ryb2tlPSIjMTcxODJiIiBzdHJva2Utd2lkdGg9IjMuMiI+PC9wYXRoPjwvZz48ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSgyMTMgMTA0KSByb3RhdGUoLTkpIHNjYWxlKDAuNjQpIiA+PHBhdGggZD0iTS0xNiAtNEwtNSAtN0wtMSAtMThMNSAtN0wxNyAtNUw5IDRMMTEgMTdMMCAxMEwtMTIgMTZMLTkgNFoiIGZpbGw9IiNmZmNjMzUiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIzLjIiPjwvcGF0aD48L2c+PHJlY3QgeD0iMCIgeT0iMCIgd2lkdGg9IjI0MCIgaGVpZ2h0PSIyNDAiIHJ4PSIwIiBmaWxsPSJ1cmwoI3BhcGVyKSIgc3Ryb2tlPSIjMTcxODJiIiBzdHJva2Utd2lkdGg9IjAiPjwvcmVjdD48L3N2Zz4=","18":"data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNDAgMjQwIiBmaWxsPSJub25lIiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiPjxkZWZzPjxwYXR0ZXJuIGlkPSJkb3RzIiB3aWR0aD0iNi41IiBoZWlnaHQ9IjYuNSIgcGF0dGVyblVuaXRzPSJ1c2VyU3BhY2VPblVzZSIgcGF0dGVyblRyYW5zZm9ybT0icm90YXRlKDI0KSI+PGNpcmNsZSBjeD0iMy4yNSIgY3k9IjMuMjUiIHI9IjEuNTUiIGZpbGw9IiMxNzE4MmIiIG9wYWNpdHk9Ii4zMyIvPjwvcGF0dGVybj48cGF0dGVybiBpZD0icGFwZXIiIHdpZHRoPSIxMyIgaGVpZ2h0PSIxMSIgcGF0dGVyblVuaXRzPSJ1c2VyU3BhY2VPblVzZSIgcGF0dGVyblRyYW5zZm9ybT0icm90YXRlKDE3KSI+PHBhdGggZD0iTTEgMWgxLjI1di43SDF6TTcgOWguNXYxSDd6TTkgNGgxLjJ2LjlIOXoiIGZpbGw9IiNmZmZiZTkiIG9wYWNpdHk9Ii4xNyIvPjxwYXRoIGQ9Ik0xIDdoMXYuN0gxek00IDJoLjd2MUg0ek04IDNoLjh2MUg4eiIgZmlsbD0iIzE3MTgyYiIgb3BhY2l0eT0iLjA5Ii8+PC9wYXR0ZXJuPjwvZGVmcz48cmVjdCB4PSIwIiB5PSIwIiB3aWR0aD0iMjQwIiBoZWlnaHQ9IjI0MCIgcng9IjAiIGZpbGw9IiNkNzcyMjUiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIwIj48L3JlY3Q+PGVsbGlwc2UgY3g9IjEyMiIgY3k9IjExMiIgcng9Ijk1IiByeT0iOTUiIGZpbGw9IiNmZmQ4NTAiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIwIj48L2VsbGlwc2U+PGcgdHJhbnNmb3JtPSIiIG9wYWNpdHk9IjAuNDYiPjxlbGxpcHNlIGN4PSIxMjIiIGN5PSIxMTIiIHJ4PSI5NSIgcnk9Ijk1IiBmaWxsPSJ1cmwoI2RvdHMpIiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iMCI+PC9lbGxpcHNlPjwvZz48ZyB0cmFuc2Zvcm09IiIgb3BhY2l0eT0iMC43OCI+PHBhdGggZD0iTS01IDE0NSBRMzIgMTA0IDc4IDE3NSBRMTEwIDIxNiAxOTkgMTQ1IFEyNDYgMTA5IDI2NCAxMzUgVjI2MEgtNVoiIGZpbGw9InVybCgjZG90cykiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIwIj48L3BhdGg+PC9nPjxnIHRyYW5zZm9ybT0iIiBvcGFjaXR5PSIwLjQiPjxyZWN0IHg9IjEwIiB5PSIxOCIgd2lkdGg9IjYiIGhlaWdodD0iMTAiIHJ4PSIyIiBmaWxsPSIjZmZmNGQ0IiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iMCI+PC9yZWN0PjxyZWN0IHg9IjMyIiB5PSIyMy41NjkyMTEzNDAyNTQ1NiIgd2lkdGg9IjciIGhlaWdodD0iMTUiIHJ4PSIyIiBmaWxsPSIjZmZmNGQ0IiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iMCI+PC9yZWN0PjxyZWN0IHg9IjU0IiB5PSIyNC43NDc4ODA5NzMwNjcxMzciIHdpZHRoPSI4IiBoZWlnaHQ9IjEwIiByeD0iMiIgZmlsbD0iI2ZmZjRkNCIgc3Ryb2tlPSIjMTcxODJiIiBzdHJva2Utd2lkdGg9IjAiPjwvcmVjdD48cmVjdCB4PSI3NiIgeT0iMjAuNjA2NzkzMjc1OTc1Mzg4IiB3aWR0aD0iNiIgaGVpZ2h0PSIxNSIgcng9IjIiIGZpbGw9IiNmZmY0ZDQiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIwIj48L3JlY3Q+PHJlY3QgeD0iOTgiIHk9IjE0LjQxMDYxNDg0ODUwOTkzMyIgd2lkdGg9IjciIGhlaWdodD0iMTAiIHJ4PSIyIiBmaWxsPSIjZmZmNGQ0IiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iMCI+PC9yZWN0PjxyZWN0IHg9IjEyMCIgeT0iMTEuMDQ0MTYyOTc0NTY1NzQ3IiB3aWR0aD0iOCIgaGVpZ2h0PSIxNSIgcng9IjIiIGZpbGw9IiNmZmY0ZDQiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIwIj48L3JlY3Q+PHJlY3QgeD0iMTQyIiB5PSIxMy4xNjE0MTI1OTg4MjAxMTQiIHdpZHRoPSI2IiBoZWlnaHQ9IjEwIiByeD0iMiIgZmlsbD0iI2ZmZjRkNCIgc3Ryb2tlPSIjMTcxODJiIiBzdHJva2Utd2lkdGg9IjAiPjwvcmVjdD48cmVjdCB4PSIxNjQiIHk9IjE5LjA5MzIwOTQ3MDgwMjQ4NSIgd2lkdGg9IjciIGhlaWdodD0iMTUiIHJ4PSIyIiBmaWxsPSIjZmZmNGQ0IiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iMCI+PC9yZWN0PjxyZWN0IHg9IjE4NiIgeT0iMjQuMTYzMTY0MDY2ODcxMjQiIHdpZHRoPSI4IiBoZWlnaHQ9IjEwIiByeD0iMiIgZmlsbD0iI2ZmZjRkNCIgc3Ryb2tlPSIjMTcxODJiIiBzdHJva2Utd2lkdGg9IjAiPjwvcmVjdD48cmVjdCB4PSIyMDgiIHk9IjI0LjM3NDMyODU3MDAyMDEwOCIgd2lkdGg9IjYiIGhlaWdodD0iMTUiIHJ4PSIyIiBmaWxsPSIjZmZmNGQ0IiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iMCI+PC9yZWN0PjxyZWN0IHg9IjIzMCIgeT0iMTkuNTYwMjI5Mzk4NzAxNzIyIiB3aWR0aD0iNyIgaGVpZ2h0PSIxMCIgcng9IjIiIGZpbGw9IiNmZmY0ZDQiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIwIj48L3JlY3Q+PC9nPjxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDg1IDE3MCkgcm90YXRlKDUpIHNjYWxlKDEuMzEpIiA+PHBhdGggZD0iTS0zMCAtMjcgUS01NyAyIC00NyAzNVEtMjcgNTkgMzAgNDhRNTYgMzQgNDYgOUwyOSAtMjhaIiBmaWxsPSIjZmZhZDRmIiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iNSI+PC9wYXRoPjxwYXRoIGQ9Ik0tMjYgLTE4US00MiAyMiAtMTYgNDNRMjYgNTEgMjMgMjVMMjAgLTE5WiIgZmlsbD0iI2ZmZjRkNCIgc3Ryb2tlPSIjMTcxODJiIiBzdHJva2Utd2lkdGg9IjAiPjwvcGF0aD48cGF0aCBkPSJNLTM5IC0xOFEtNSAwIDM4IC0xNkwzOSAtNlExMCAxMyAtNDAgLTZaIiBmaWxsPSIjZjQ0OTRiIiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iMyI+PC9wYXRoPjxlbGxpcHNlIGN4PSIxIiBjeT0iMCIgcng9IjgiIHJ5PSI4IiBmaWxsPSIjZmZjYzM1IiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iMi42Ij48L2VsbGlwc2U+PHBhdGggZD0iTS0yIDFINCIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjMTcxODJiIiBzdHJva2Utd2lkdGg9IjIiPjwvcGF0aD48L2c+PGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoNzkgOTkpIHJvdGF0ZSgtOSkgc2NhbGUoMS4wOSkiID48cGF0aCBkPSJNLTUzIC0xMiBRLTYwIC0zNSAtNDkgLTYxUS0zMSAtNTQgLTE4IC0zNyBRMSAtNDEgMTkgLTM2IFE0MSAtNTYgNTEgLTU4IFE1OSAtMzQgNTMgLTEwIFE2NSAzIDU2IDIxIFE0MyA0MyAwIDQzIFEtNDAgNDMgLTU1IDI0IFEtNjYgOSAtNTMgLTEyWiIgZmlsbD0iI2ZmYWQ0ZiIgc3Ryb2tlPSIjMTcxODJiIiBzdHJva2Utd2lkdGg9IjUuNSI+PC9wYXRoPjxwYXRoIGQ9Ik0tNTggNlEtMzMgMzQgMTQgMzBRNTAgMjcgNTcgNFE1OSAzNCAxNyA0MFEtNDggNDkgLTU4IDYiIGZpbGw9IiNlNDY5M2UiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIwIj48L3BhdGg+PHBhdGggZD0iTTI0IC0zM0w0OCAtNTBRNTEgLTMwIDQ2IC0xOCBRMzcgLTI5IDI0IC0zM1oiIGZpbGw9IiNmNDkxODQiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIyLjMiPjwvcGF0aD48ZyB0cmFuc2Zvcm09InNjYWxlKC0xIDEpIiA+PHBhdGggZD0iTTI0IC0zM0w0OCAtNTBRNTEgLTMwIDQ2IC0xOCBRMzcgLTI5IDI0IC0zM1oiIGZpbGw9IiNmNDkxODQiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIyLjMiPjwvcGF0aD48L2c+PHBhdGggZD0iTTUzIC01TDM5IC0xTDU0IDRaTTUxIDEwTDQwIDEyTDQ5IDE4WiIgZmlsbD0iI2U0NjkzZSIgc3Ryb2tlPSIjMTcxODJiIiBzdHJva2Utd2lkdGg9IjAiPjwvcGF0aD48ZyB0cmFuc2Zvcm09InNjYWxlKC0xIDEpIiA+PHBhdGggZD0iTTUzIC01TDM5IC0xTDU0IDRaTTUxIDEwTDQwIDEyTDQ5IDE4WiIgZmlsbD0iI2U0NjkzZSIgc3Ryb2tlPSIjMTcxODJiIiBzdHJva2Utd2lkdGg9IjAiPjwvcGF0aD48L2c+PHBhdGggZD0iTS0xNCAtMzVMLTEwIC0yMkwtNiAtMzRMLTEgLTE4TDUgLTM1TDEwIC0yMkwxNSAtMzVRMSAtMzkgLTE0IC0zNVoiIGZpbGw9IiNlNDY5M2UiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIwIj48L3BhdGg+PHBhdGggZD0iTS0zMyAyMlEtMzMgNiAtMTIgOEwwIDFMMTIgOFEzMyA2IDMzIDIyUTMwIDM5IDAgMzlRLTMxIDM5IC0zMyAyMloiIGZpbGw9IiNmZmY0ZDQiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIwIj48L3BhdGg+PHBhdGggZD0iTTggMlExOSAtMTUgMzMgMiIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjMTcxODJiIiBzdHJva2Utd2lkdGg9IjUiPjwvcGF0aD48ZyB0cmFuc2Zvcm09InNjYWxlKC0xIDEpIiA+PHBhdGggZD0iTTggMlExOSAtMTUgMzMgMiIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjMTcxODJiIiBzdHJva2Utd2lkdGg9IjUiPjwvcGF0aD48L2c+PGVsbGlwc2UgY3g9IjM2IiBjeT0iMTUiIHJ4PSI3IiByeT0iMy40IiBmaWxsPSIjZmY5OGE5IiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iMCI+PC9lbGxpcHNlPjxwYXRoIGQ9Ik00OCA4TDY1IDRNNDggMTVMNjYgMTgiIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIyLjgiPjwvcGF0aD48ZyB0cmFuc2Zvcm09InNjYWxlKC0xIDEpIiA+PGVsbGlwc2UgY3g9IjM2IiBjeT0iMTUiIHJ4PSI3IiByeT0iMy40IiBmaWxsPSIjZmY5OGE5IiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iMCI+PC9lbGxpcHNlPjxwYXRoIGQ9Ik00OCA4TDY1IDRNNDggMTVMNjYgMTgiIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIyLjgiPjwvcGF0aD48L2c+PHBhdGggZD0iTS01IDlRMCA2IDUgOUwwIDE0WiIgZmlsbD0iI2Y0NDk0YiIgc3Ryb2tlPSIjMTcxODJiIiBzdHJva2Utd2lkdGg9IjIuNCI+PC9wYXRoPjxwYXRoIGQ9Ik0tMTQgMThRMCAyMCAxNCAxOFE5IDM1IDAgMzRRLTExIDMzIC0xNCAxOFoiIGZpbGw9IiMxNzE4MmIiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIyLjUiPjwvcGF0aD48cGF0aCBkPSJNLTggMjhRMSAyMyA5IDI4UTAgMzkgLTggMjhaIiBmaWxsPSIjZjQ0OTRiIiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iMCI+PC9wYXRoPjwvZz48cGF0aCBkPSJNMjkgNDRMMTkgNkw0OCAxOEw2MCAxTDc2IDIyTDEwMCAxM0wxMDEgNDJaIiBmaWxsPSIjZmZjYzM1IiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iNCI+PC9wYXRoPjxlbGxpcHNlIGN4PSI1OCIgY3k9IjI5IiByeD0iNyIgcnk9IjciIGZpbGw9IiNmNDQ5NGIiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIzIj48L2VsbGlwc2U+PHBhdGggZD0iTTExNCA4OUwxNTcgODBMMTk4IDk4UTE4OCAxMzQgMTY1IDE0MVYxNzBMMTkxIDE4OUgxMjRMMTQ3IDE3MFYxNDFRMTIyIDEzNCAxMTQgODlaIiBmaWxsPSIjZmZjYzM1IiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iNSI+PC9wYXRoPjxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDE2MiA3NSkgcm90YXRlKDE1KSBzY2FsZSgxLjA0KSIgPjxwYXRoIGQ9Ik0tNjIgMFEtMzQgLTQ0IDM0IC0xMUw2MyAtMzBMNTQgMkw2MSAyOUwzMiAxMlEtMzggNDIgLTYyIDBaIiBmaWxsPSIjZmZjYzM1IiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iNCI+PC9wYXRoPjxwYXRoIGQ9Ik0tNTggM1EtMTQgMjQgMzIgOFEtMTYgMzYgLTU4IDNaIiBmaWxsPSIjZmZmNGQ0IiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iMCI+PC9wYXRoPjxwYXRoIGQ9Ik0tMjUgLTIxUS03IDAgLTIzIDIxIiBmaWxsPSJub25lIiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iMy40Ij48L3BhdGg+PGVsbGlwc2UgY3g9Ii0zOCIgY3k9Ii00IiByeD0iNiIgcnk9IjciIGZpbGw9IiNmZmZkZjAiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIyIj48L2VsbGlwc2U+PGVsbGlwc2UgY3g9Ii00MCIgY3k9Ii00IiByeD0iMyIgcnk9IjMiIGZpbGw9IiMxNzE4MmIiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIwIj48L2VsbGlwc2U+PHBhdGggZD0iTS01NSA2TC00OSA1TTAgLTlMOCAtNEwwIDFNMTUgLTZMMjIgLTFMMTUgNE0tMiA2TDYgMTEiIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIyLjQiPjwvcGF0aD48L2c+PGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoMTM2IDE2MSkgcm90YXRlKDIxKSBzY2FsZSgxKSIgPjxwYXRoIGQ9Ik0tOSAxM1EtMjcgNCAtMTggLThRLTE1IC0xNiAtOCAtMTRRMCAtMjMgNyAtMTRRMjEgLTE3IDIxIC0zUTIzIDEzIDYgMTZaIiBmaWxsPSIjZmZhZDRmIiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iNC40Ij48L3BhdGg+PHBhdGggZD0iTS0xNSA2UTUgMTYgMTkgMFExNyAxNiA1IDE0TC02IDEyWiIgZmlsbD0iI2U0NjkzZSIgc3Ryb2tlPSIjMTcxODJiIiBzdHJva2Utd2lkdGg9IjAiPjwvcGF0aD48cGF0aCBkPSJNLTkgLTEzTC04IC03TTYgLTEzTDYgLTciIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIyLjYiPjwvcGF0aD48L2c+PGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoMTkzIDE1MCkgcm90YXRlKC0xNSkgc2NhbGUoMC45OCkiID48cGF0aCBkPSJNLTkgMTNRLTI3IDQgLTE4IC04US0xNSAtMTYgLTggLTE0UTAgLTIzIDcgLTE0UTIxIC0xNyAyMSAtM1EyMyAxMyA2IDE2WiIgZmlsbD0iI2ZmYWQ0ZiIgc3Ryb2tlPSIjMTcxODJiIiBzdHJva2Utd2lkdGg9IjQuNCI+PC9wYXRoPjxwYXRoIGQ9Ik0tMTUgNlE1IDE2IDE5IDBRMTcgMTYgNSAxNEwtNiAxMloiIGZpbGw9IiNlNDY5M2UiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIwIj48L3BhdGg+PHBhdGggZD0iTS05IC0xM0wtOCAtN002IC0xM0w2IC03IiBmaWxsPSJub25lIiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iMi42Ij48L3BhdGg+PC9nPjxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDIwMSAyNikgcm90YXRlKC0xMSkgc2NhbGUoMC42NykiID48cGF0aCBkPSJNLTE2IC00TC01IC03TC0xIC0xOEw1IC03TDE3IC01TDkgNEwxMSAxN0wwIDEwTC0xMiAxNkwtOSA0WiIgZmlsbD0iI2ZmY2MzNSIgc3Ryb2tlPSIjMTcxODJiIiBzdHJva2Utd2lkdGg9IjMuMiI+PC9wYXRoPjwvZz48ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSgxMzQgMzQpIHJvdGF0ZSgxNSkgc2NhbGUoMC40OSkiID48cGF0aCBkPSJNLTE2IC00TC01IC03TC0xIC0xOEw1IC03TDE3IC01TDkgNEwxMSAxN0wwIDEwTC0xMiAxNkwtOSA0WiIgZmlsbD0iI2ZmZjRkNCIgc3Ryb2tlPSIjMTcxODJiIiBzdHJva2Utd2lkdGg9IjMuMiI+PC9wYXRoPjwvZz48cmVjdCB4PSIwIiB5PSIwIiB3aWR0aD0iMjQwIiBoZWlnaHQ9IjI0MCIgcng9IjAiIGZpbGw9InVybCgjcGFwZXIpIiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iMCI+PC9yZWN0Pjwvc3ZnPg==","19":"data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNDAgMjQwIiBmaWxsPSJub25lIiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiPjxkZWZzPjxwYXR0ZXJuIGlkPSJkb3RzIiB3aWR0aD0iNi41IiBoZWlnaHQ9IjYuNSIgcGF0dGVyblVuaXRzPSJ1c2VyU3BhY2VPblVzZSIgcGF0dGVyblRyYW5zZm9ybT0icm90YXRlKDI0KSI+PGNpcmNsZSBjeD0iMy4yNSIgY3k9IjMuMjUiIHI9IjEuNTUiIGZpbGw9IiMxNzE4MmIiIG9wYWNpdHk9Ii4zMyIvPjwvcGF0dGVybj48cGF0dGVybiBpZD0icGFwZXIiIHdpZHRoPSIxMyIgaGVpZ2h0PSIxMSIgcGF0dGVyblVuaXRzPSJ1c2VyU3BhY2VPblVzZSIgcGF0dGVyblRyYW5zZm9ybT0icm90YXRlKDE3KSI+PHBhdGggZD0iTTEgMWgxLjI1di43SDF6TTcgOWguNXYxSDd6TTkgNGgxLjJ2LjlIOXoiIGZpbGw9IiNmZmZiZTkiIG9wYWNpdHk9Ii4xNyIvPjxwYXRoIGQ9Ik0xIDdoMXYuN0gxek00IDJoLjd2MUg0ek04IDNoLjh2MUg4eiIgZmlsbD0iIzE3MTgyYiIgb3BhY2l0eT0iLjA5Ii8+PC9wYXR0ZXJuPjwvZGVmcz48cmVjdCB4PSIwIiB5PSIwIiB3aWR0aD0iMjQwIiBoZWlnaHQ9IjI0MCIgcng9IjAiIGZpbGw9IiM3MDM4NjEiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIwIj48L3JlY3Q+PGVsbGlwc2UgY3g9IjEyMiIgY3k9IjExMiIgcng9Ijk1IiByeT0iOTUiIGZpbGw9IiNiZDZkOTUiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIwIj48L2VsbGlwc2U+PGcgdHJhbnNmb3JtPSIiIG9wYWNpdHk9IjAuNDYiPjxlbGxpcHNlIGN4PSIxMjIiIGN5PSIxMTIiIHJ4PSI5NSIgcnk9Ijk1IiBmaWxsPSJ1cmwoI2RvdHMpIiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iMCI+PC9lbGxpcHNlPjwvZz48ZyB0cmFuc2Zvcm09IiIgb3BhY2l0eT0iMC43OCI+PHBhdGggZD0iTS01IDE0NSBRMzIgMTA0IDc4IDE3NSBRMTEwIDIxNiAxOTkgMTQ1IFEyNDYgMTA5IDI2NCAxMzUgVjI2MEgtNVoiIGZpbGw9InVybCgjZG90cykiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIwIj48L3BhdGg+PC9nPjxnIHRyYW5zZm9ybT0iIiBvcGFjaXR5PSIwLjkiPjxlbGxpcHNlIGN4PSIyMzYiIGN5PSIyOSIgcng9IjM5IiByeT0iMzkiIGZpbGw9InVybCgjZG90cykiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIwIj48L2VsbGlwc2U+PGVsbGlwc2UgY3g9IjAiIGN5PSIyMiIgcng9IjMwIiByeT0iMzAiIGZpbGw9InVybCgjZG90cykiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIwIj48L2VsbGlwc2U+PC9nPjxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDgxIDYxKSByb3RhdGUoMTcpIHNjYWxlKDEuMDMpIiA+PHBhdGggZD0iTS00MyA5US01OCAtOCAtMzcgLTExUS0yNyAtMjggLTE0IC0yMFExIC0zOSAxNiAtMTlRNDEgLTI4IDM4IC01UTY1IC0xIDQ0IDEyUTAgMjIgLTQzIDlaIiBmaWxsPSIjY2NiZGNiIiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iNCI+PC9wYXRoPjxwYXRoIGQ9Ik0tNDQgNVEtMjAgMjAgNDAgNkwzNyAxMlEtMjAgMTkgLTQ0IDVaIiBmaWxsPSJ1cmwoI2RvdHMpIiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iMCI+PC9wYXRoPjwvZz48ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSgxNDggMzcpIHJvdGF0ZSgtMTEpIHNjYWxlKDAuOTQpIiA+PHBhdGggZD0iTS00MyA5US01OCAtOCAtMzcgLTExUS0yNyAtMjggLTE0IC0yMFExIC0zOSAxNiAtMTlRNDEgLTI4IDM4IC01UTY1IC0xIDQ0IDEyUTAgMjIgLTQzIDlaIiBmaWxsPSIjYmJiMWNjIiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iNCI+PC9wYXRoPjxwYXRoIGQ9Ik0tNDQgNVEtMjAgMjAgNDAgNkwzNyAxMlEtMjAgMTkgLTQ0IDVaIiBmaWxsPSJ1cmwoI2RvdHMpIiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iMCI+PC9wYXRoPjwvZz48ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSgxMjAgMTkwKSByb3RhdGUoMCkgc2NhbGUoMS4yKSIgPjxwYXRoIGQ9Ik0tMzAgLTI3IFEtNTcgMiAtNDcgMzVRLTI3IDU5IDMwIDQ4UTU2IDM0IDQ2IDlMMjkgLTI4WiIgZmlsbD0iIzI5Mjk0MiIgc3Ryb2tlPSIjMTcxODJiIiBzdHJva2Utd2lkdGg9IjUiPjwvcGF0aD48cGF0aCBkPSJNLTI2IC0xOFEtNDIgMjIgLTE2IDQzUTI2IDUxIDIzIDI1TDIwIC0xOVoiIGZpbGw9IiNmZmY0ZDQiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIwIj48L3BhdGg+PHBhdGggZD0iTS0zOSAtMThRLTUgMCAzOCAtMTZMMzkgLTZRMTAgMTMgLTQwIC02WiIgZmlsbD0iI2Y0NDk0YiIgc3Ryb2tlPSIjMTcxODJiIiBzdHJva2Utd2lkdGg9IjMiPjwvcGF0aD48ZWxsaXBzZSBjeD0iMSIgY3k9IjAiIHJ4PSI4IiByeT0iOCIgZmlsbD0iI2ZmY2MzNSIgc3Ryb2tlPSIjMTcxODJiIiBzdHJva2Utd2lkdGg9IjIuNiI+PC9lbGxpcHNlPjxwYXRoIGQ9Ik0tMiAxSDQiIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIyIj48L3BhdGg+PC9nPjxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDEyMCAxMjUpIHJvdGF0ZSgyKSBzY2FsZSgxLjMzKSIgPjxwYXRoIGQ9Ik0tNTMgLTEyIFEtNjAgLTM1IC00OSAtNjFRLTMxIC01NCAtMTggLTM3IFExIC00MSAxOSAtMzYgUTQxIC01NiA1MSAtNTggUTU5IC0zNCA1MyAtMTAgUTY1IDMgNTYgMjEgUTQzIDQzIDAgNDMgUS00MCA0MyAtNTUgMjQgUS02NiA5IC01MyAtMTJaIiBmaWxsPSIjMjkyOTQyIiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iNS41Ij48L3BhdGg+PHBhdGggZD0iTS01OCA2US0zMyAzNCAxNCAzMFE1MCAyNyA1NyA0UTU5IDM0IDE3IDQwUS00OCA0OSAtNTggNiIgZmlsbD0iIzUwNTM2YiIgc3Ryb2tlPSIjMTcxODJiIiBzdHJva2Utd2lkdGg9IjAiPjwvcGF0aD48cGF0aCBkPSJNMjQgLTMzTDQ4IC01MFE1MSAtMzAgNDYgLTE4IFEzNyAtMjkgMjQgLTMzWiIgZmlsbD0iI2U1YTFhNSIgc3Ryb2tlPSIjMTcxODJiIiBzdHJva2Utd2lkdGg9IjIuMyI+PC9wYXRoPjxnIHRyYW5zZm9ybT0ic2NhbGUoLTEgMSkiID48cGF0aCBkPSJNMjQgLTMzTDQ4IC01MFE1MSAtMzAgNDYgLTE4IFEzNyAtMjkgMjQgLTMzWiIgZmlsbD0iI2U1YTFhNSIgc3Ryb2tlPSIjMTcxODJiIiBzdHJva2Utd2lkdGg9IjIuMyI+PC9wYXRoPjwvZz48cGF0aCBkPSJNNTMgLTVMMzkgLTFMNTQgNFpNNTEgMTBMNDAgMTJMNDkgMThaIiBmaWxsPSIjNTA1MzZiIiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iMCI+PC9wYXRoPjxnIHRyYW5zZm9ybT0ic2NhbGUoLTEgMSkiID48cGF0aCBkPSJNNTMgLTVMMzkgLTFMNTQgNFpNNTEgMTBMNDAgMTJMNDkgMThaIiBmaWxsPSIjNTA1MzZiIiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iMCI+PC9wYXRoPjwvZz48cGF0aCBkPSJNLTMzIDIyUS0zMyA2IC0xMiA4TDAgMUwxMiA4UTMzIDYgMzMgMjJRMzAgMzkgMCAzOVEtMzEgMzkgLTMzIDIyWiIgZmlsbD0iI2ZmZjRkNCIgc3Ryb2tlPSIjMTcxODJiIiBzdHJva2Utd2lkdGg9IjAiPjwvcGF0aD48cGF0aCBkPSJNNyAtMTlRMjAgLTI4IDI4IC0yMkwxMSAtMTVaIiBmaWxsPSIjNTA1MzZiIiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iMCI+PC9wYXRoPjxnIHRyYW5zZm9ybT0ic2NhbGUoLTEgMSkiID48cGF0aCBkPSJNNyAtMTlRMjAgLTI4IDI4IC0yMkwxMSAtMTVaIiBmaWxsPSIjNTA1MzZiIiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iMCI+PC9wYXRoPjwvZz48cGF0aCBkPSJNNiAtMTlRMTMgLTEwIDM2IC0xNSIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjMTcxODJiIiBzdHJva2Utd2lkdGg9IjMiPjwvcGF0aD48ZWxsaXBzZSBjeD0iMjAiIGN5PSItMSIgcng9IjE0LjUiIHJ5PSIxNi40IiBmaWxsPSIjZmZmNGQ0IiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iMy43Ij48L2VsbGlwc2U+PGVsbGlwc2UgY3g9IjE3IiBjeT0iLTEiIHJ4PSI2LjYiIHJ5PSIxMSIgZmlsbD0iIzE3MTgyYiIgc3Ryb2tlPSIjMTcxODJiIiBzdHJva2Utd2lkdGg9IjAiPjwvZWxsaXBzZT48ZWxsaXBzZSBjeD0iMTkiIGN5PSItNiIgcng9IjIuMyIgcnk9IjIuMyIgZmlsbD0iI2ZmZmRmMCIgc3Ryb2tlPSIjMTcxODJiIiBzdHJva2Utd2lkdGg9IjAiPjwvZWxsaXBzZT48ZyB0cmFuc2Zvcm09InNjYWxlKC0xIDEpIiA+PHBhdGggZD0iTTYgLTE5UTEzIC0xMCAzNiAtMTUiIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIzIj48L3BhdGg+PGVsbGlwc2UgY3g9IjIwIiBjeT0iLTEiIHJ4PSIxNC41IiByeT0iMTYuNCIgZmlsbD0iI2ZmZjRkNCIgc3Ryb2tlPSIjMTcxODJiIiBzdHJva2Utd2lkdGg9IjMuNyI+PC9lbGxpcHNlPjxlbGxpcHNlIGN4PSIyMiIgY3k9Ii0xIiByeD0iNi42IiByeT0iMTEiIGZpbGw9IiMxNzE4MmIiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIwIj48L2VsbGlwc2U+PGVsbGlwc2UgY3g9IjE5IiBjeT0iLTYiIHJ4PSIyLjMiIHJ5PSIyLjMiIGZpbGw9IiNmZmZkZjAiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIwIj48L2VsbGlwc2U+PC9nPjxlbGxpcHNlIGN4PSIzNiIgY3k9IjE1IiByeD0iNyIgcnk9IjMuNCIgZmlsbD0iI2ZmOThhOSIgc3Ryb2tlPSIjMTcxODJiIiBzdHJva2Utd2lkdGg9IjAiPjwvZWxsaXBzZT48cGF0aCBkPSJNNDggOEw2NSA0TTQ4IDE1TDY2IDE4IiBmaWxsPSJub25lIiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iMi44Ij48L3BhdGg+PGcgdHJhbnNmb3JtPSJzY2FsZSgtMSAxKSIgPjxlbGxpcHNlIGN4PSIzNiIgY3k9IjE1IiByeD0iNyIgcnk9IjMuNCIgZmlsbD0iI2ZmOThhOSIgc3Ryb2tlPSIjMTcxODJiIiBzdHJva2Utd2lkdGg9IjAiPjwvZWxsaXBzZT48cGF0aCBkPSJNNDggOEw2NSA0TTQ4IDE1TDY2IDE4IiBmaWxsPSJub25lIiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iMi44Ij48L3BhdGg+PC9nPjxwYXRoIGQ9Ik0tNSA5UTAgNiA1IDlMMCAxNFoiIGZpbGw9IiNmNDQ5NGIiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIyLjQiPjwvcGF0aD48cGF0aCBkPSJNLTEwIDI1UTAgMTYgMTAgMjUiIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSIzLjIiPjwvcGF0aD48L2c+PGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoMTYxIDEzOSkgcm90YXRlKDMpIHNjYWxlKDAuNzUpIiA+PHBhdGggZD0iTTAgLTE3US0xOSA5IC0yIDEyUTE3IDE0IDAgLTE3WiIgZmlsbD0iI2FjZWFmZiIgc3Ryb2tlPSIjMTcxODJiIiBzdHJva2Utd2lkdGg9IjMiPjwvcGF0aD48ZWxsaXBzZSBjeD0iLTMiIGN5PSI0IiByeD0iMi41IiByeT0iMi41IiBmaWxsPSIjZmZmZGYwIiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iMCI+PC9lbGxpcHNlPjwvZz48ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSg4MSAxOTgpIHJvdGF0ZSgtMTUpIHNjYWxlKDEuMDUpIiA+PHBhdGggZD0iTS05IDEzUS0yNyA0IC0xOCAtOFEtMTUgLTE2IC04IC0xNFEwIC0yMyA3IC0xNFEyMSAtMTcgMjEgLTNRMjMgMTMgNiAxNloiIGZpbGw9IiMyOTI5NDIiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSI0LjQiPjwvcGF0aD48cGF0aCBkPSJNLTE1IDZRNSAxNiAxOSAwUTE3IDE2IDUgMTRMLTYgMTJaIiBmaWxsPSIjNTA1MzZiIiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iMCI+PC9wYXRoPjxwYXRoIGQ9Ik0tOSAtMTNMLTggLTdNNiAtMTNMNiAtNyIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjMTcxODJiIiBzdHJva2Utd2lkdGg9IjIuNiI+PC9wYXRoPjwvZz48ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSgxNTQgMTk4KSByb3RhdGUoMTMpIHNjYWxlKDEuMDUpIiA+PHBhdGggZD0iTS05IDEzUS0yNyA0IC0xOCAtOFEtMTUgLTE2IC04IC0xNFEwIC0yMyA3IC0xNFEyMSAtMTcgMjEgLTNRMjMgMTMgNiAxNloiIGZpbGw9IiMyOTI5NDIiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSI0LjQiPjwvcGF0aD48cGF0aCBkPSJNLTE1IDZRNSAxNiAxOSAwUTE3IDE2IDUgMTRMLTYgMTJaIiBmaWxsPSIjNTA1MzZiIiBzdHJva2U9IiMxNzE4MmIiIHN0cm9rZS13aWR0aD0iMCI+PC9wYXRoPjxwYXRoIGQ9Ik0tOSAtMTNMLTggLTdNNiAtMTNMNiAtNyIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjMTcxODJiIiBzdHJva2Utd2lkdGg9IjIuNiI+PC9wYXRoPjwvZz48cGF0aCBkPSJNNTAgODRMMzAgNjdNMTc5IDM2TDE5MSAyME0yMDkgMTU2TDIyMiAxNDgiIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzE3MTgyYiIgc3Ryb2tlLXdpZHRoPSI0Ij48L3BhdGg+PHJlY3QgeD0iMCIgeT0iMCIgd2lkdGg9IjI0MCIgaGVpZ2h0PSIyNDAiIHJ4PSIwIiBmaWxsPSJ1cmwoI3BhcGVyKSIgc3Ryb2tlPSIjMTcxODJiIiBzdHJva2Utd2lkdGg9IjAiPjwvcmVjdD48L3N2Zz4="});
// END ESSENTIAL ART
const missingArt=new Map();
const img=(art,alt='',face=false)=>{
  const source=essentialArt[art]||missingArt.get(String(art))||'art/'+art+'.svg';
  const pending=face?' class="cardArt" data-face-art decoding="async"':'';
  return '<img draggable="false" src="'+source+'" alt="'+alt+'" data-art="'+art+'"'+pending+'>';
};
// Card art is a stable, public set. Warm those files once, in numeric order,
// independently of any seed, seat count, draw position or hidden card.
const warmArtRefs=[];
let warmArtScheduled=false;
function warmCardArt(){
  if(warmArtScheduled||typeof Image!=='function')return;
  warmArtScheduled=true;
  function queue(){
    for(let id=0;id<=16;id++){
      const eager=new Image();
      if('fetchPriority' in eager)eager.fetchPriority='low';
      eager.decoding='async';
      warmArtRefs.push(eager);
      eager.src='art/'+id+'.svg';
    }
  }
  if(typeof window.requestIdleCallback==='function')window.requestIdleCallback(queue,{timeout:450});
  else setTimeout(queue,0);
}
function markFaceArt(el){
  if(el?.tagName!=='IMG'||!el.isConnected||!el.hasAttribute('data-face-art')||!el.complete||!el.naturalWidth)return;
  el.setAttribute('data-art-ready','');
}
const avatar=i=>img('avatar'+i);
const button=(act,text,cls='',extra='')=>'<button type="button" class="'+cls+'" data-act="'+act+'" '+extra+'>'+text+'</button>';
const cta=(act,text,cls='',disabled=false,id='')=>button(act,text,'cta '+cls,(disabled?'disabled ':'')+(id?'id="'+id+'"':''));
const roleIcon=t=>({bomb:'fuse',defuse:'shears',nope:'stop',skip:'skip',attack:'attack',target:'target',favor:'hand',shuffle:'mix',future:'eye',alter:'order',bottom:'draw',wild:'magic'})[t]||(cats.includes(t)?'cat_'+t:'paw');
// Error events do not bubble. Capture just game art and keep the image
// box, control name and author art on every working network path.
function artFailure(el){
  if(el?.tagName!=='IMG'||!el.isConnected)return;
  const src=el.getAttribute('src'),art=el.dataset.art||(src==='art/back.svg'?'back':'');
  if(!/^(?:back|avatar[0-7]|[0-9]|1[0-9])$/.test(art)||src!=='art/'+art+'.svg')return;
  let backup=missingArt.get(art);
  if(!backup){
    const type=keys.find(k=>String(C[k].art)===art);
    const role=type?roleIcon(type):art==='back'?'cards':'paw',ink=type?C[type].color:'#ffd783';
    // Only bundled glyphs and palette values enter this self-contained image.
    const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" rx="7" fill="#202836"/><rect x="2" y="2" width="36" height="36" rx="6" fill="none" stroke="'+ink+'" stroke-opacity=".5"/><g transform="translate(8 8)" fill="none" color="'+ink+'" stroke="'+ink+'" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+icons[role]+'</g></svg>';
    backup='data:image/svg+xml,'+encodeURIComponent(svg);
    missingArt.set(art,backup);
  }
  if(el.hasAttribute?.('data-art-ready'))el.removeAttribute('data-art-ready');
  el.setAttribute('src',backup);
}
document.addEventListener('load',ev=>markFaceArt(ev.target),true);
document.addEventListener('error',ev=>artFailure(ev.target),true);
const stockArt=$('stock').querySelector('img');
if(stockArt?.complete&&!stockArt.naturalWidth)artFailure(stockArt);
warmCardArt();
function cardFace(type,handCard,chosen=false){
  const c=C[type],glyph=roleIcon(type);
  return img(c.art,'',true)+'<span class="artWaiting" aria-hidden="true">'+icon('paw')+'</span><span class="strip" aria-hidden="true">'+icon(glyph)+'<span>'+c.name+'</span></span>'+(chosen?'<span class="choice">'+icon('check')+'</span>':'');
}
function card(type,{id,act,chosen=false,label,cls='',disabled=false}={}){
  const c=C[type],tag=act?'button':'span';
  const attrib=act?'type="button" data-act="'+act+'" '+(id===undefined?'':'data-id="'+id+'" ')+(disabled?'disabled ':'')+(id===undefined?'':'aria-pressed="'+chosen+'" '):'role="img" ';
  return '<'+tag+' class="card '+cls+(chosen?' chosen':'')+'" '+attrib+'data-type="'+type+'" data-length="'+c.name.length+'" aria-label="'+(label||c.name+'，'+c.hint)+'" style="--tone:'+c.color+'">'+cardFace(type,act==='pick',chosen)+'</'+tag+'>';
}
const storage={read:(k,d)=>{try{return JSON.parse(localStorage.getItem('miaoyu.3.'+k))??d}catch{return d}},write:(k,v)=>{try{localStorage.setItem('miaoyu.3.'+k,JSON.stringify(v))}catch{}}};
const PACE=Object.freeze([.5,1,2,4]);
const validPace=x=>PACE.includes(x);
const nextPace=x=>PACE[(PACE.indexOf(x)+1)%PACE.length];
const normalMotionPace=x=>x===.5?1:x;
const settings={speed:1,preference:storage.read('speedChoiceR11',0),sound:storage.read('sound',true)};
let g,s,selected=[],modal='',timer=0,generation=0,lock=0,noticeID=0,stagedSeats=4,aim=null,ask=null,reorder=[],depth=0,shownOut=false,finishOffered=false,spread=false;
let skipTip=storage.read('rotateTip',false),intro=null,presentation='setup',fiveMode=false,reclaimId=null;
function stagePresentation(stage){
  presentation=stage;$('venue').dataset.presentation=stage;$('lobby').hidden=stage!=='setup';
  for(const id of ['seats','menu','spread','ticker'])$(id).disabled=stage!=='play';
  $('pace').hidden=stage!=='play';
}
function lobby(n,refocus=false){
  stagedSeats=n;stagePresentation('setup');viewChange++;
  $('lobbySeats').innerHTML=Array.from({length:7},(_,i)=>button('lobbySeat',i+2+' 人','','data-num="'+(i+2)+'" aria-pressed="'+(n===i+2)+'"')).join('');
  $('lobbyCaption').textContent='你 + '+(n-1)+' 位电脑 · 每席 '+STARTING+' 张';
  $('lobbyStart').textContent='开始 '+n+' 人局';
  $('lobbyStart').disabled=false;
  if(refocus&&byKeys)putFocus($('lobbySeats').querySelector('[data-num="'+n+'"]'));
}
const wideView=()=>window.innerWidth>window.innerHeight&&window.innerHeight<=539;
let roundNumber=0,viewChange=0,detailType=null,heldPress=false;
// A normal draw commits at once but remains face down until it lands.
// This is visual state only: it never delays a fresh legal decision.
let incoming=null;
const feedback=(globalThis.MiaoFeedback||window.MiaoFeedback)?.create(document);
const feedbackTurn=(globalThis.MiaoFeedback||window.MiaoFeedback)?.turn;
const feedbackOutcome=(globalThis.MiaoFeedback||window.MiaoFeedback)?.outcome;
let feedbackHit=null;
const stillTurning=id=>incoming!==null&&incoming.id===id;
const lineFor=e=>e===incoming?.event?incoming.line:e.text;
const recentMarks=new WeakMap();
let nextMark=0;
function visibleRow(e){
  let mark=recentMarks.get(e);
  if(!mark){
    try{mark=crypto.randomUUID()}catch{mark='r'+(++nextMark).toString(36)}
    recentMarks.set(e,mark);
  }
  return {mark,turn:e.turn,message:lineFor(e)};
}
let choosing=false,gesture,shownChoice=-1,paused=!!document.hidden,centerKey='';
const fx=MiaoMotion.create({host:document,layer:$('motions'),reduced,card,back:img('back')});
const mixer=MiaoFoley.create({host:window,enabled:()=>settings.sound&&!paused});
const unlock=()=>mixer.unlock();
const sound=mode=>mixer.play(mode,settings.speed);
const memoryKey='miaoyu.game.v2:'+(globalThis.location?.pathname||'/');
const nav=MiaoNav.create({host:window,opened:()=>sheet.open||choosing,onBack:()=>{if(sheet.open)dismiss(true);else cancelTarget();if(choosing)nav.push()}});
// A terminal game is still the active game. Keep its receipt even between
// the final draw and the end animation. Only start() supersedes this save.
const vault=MiaoSession.vault(()=>sessionStorage,memoryKey);
const readSession=()=>vault.load();
const saveSession=()=>vault.save(g);
function closeSheet(){
  if(modal)viewChange++;
  if(sheet.open){sheet.close();if(!choosing)nav.release()}
  modal='';
}
function resumeTable(){
  if(paused||sheet.open||document.hidden||!s||intro)return;
  if(s.phase==='end'){if(!finishOffered)finish();return}
  if(!s.p[0].alive&&!shownOut){eliminated();return}
  if(s.actor===0&&shownChoice!==s.serial){
    if(s.phase==='alter'){order();return}
    if(s.phase==='reclaim'){openReclaim();return}
  }
  schedule();
}
function suspend(){
  paused=true;discardPress();viewChange++;cancelTimer();gesture?.abort();intro?.lane?.finish('hidden');if(g)saveSession();
  fx.clear();feedback?.clear();mixer.pause();
}
function resume(){
  if(document.hidden)return;
  const wasPaused=paused;paused=false;
  if(wasPaused){
    viewChange++;
    mixer.resume();
    resizeHand();measureTargets();resumeTable();
  }
}
const now=()=>performance.now();
const myTurn=()=>!!s&&!intro&&s.actor===0&&s.phase==='turn'&&s.p[0].alive;
const sorted=()=>[...s.p[0].h].sort((a,b)=>(a.type==='defuse'?99:keys.indexOf(a.type))-(b.type==='defuse'?99:keys.indexOf(b.type)));
const pickCards=()=>selected.map(id=>s.p[0].h.find(c=>c.id===id)).filter(Boolean);
const picked=()=>classify(pickCards());
const escapeText=text=>String(text).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const label=i=>s.p[i].name;
const actionEffect=(state,q)=>NightMarket.actionPerspective(state)||(combos[q.key]||C[q.key]).hint;
const current=()=>s.phase==='end'?s.winner:s.phase==='favor'?s.pending.target:s.phase==='reaction'?(g.humanAction()?0:s.pending.chain.at(-1)??s.actor):s.actor;
const canUse=key=>key&&(key==='five'?s.fiveEnabled&&g.reclaimOptions().length>0:!needsTarget(key)||g.targets(key).length>0);
const canBuildFive=()=>myTurn()&&s.fiveEnabled&&g.reclaimOptions().length>0&&
  new Set(s.p[0].h.map(c=>c.type)).size>=5;
const seatsLabel=n=>n+' 人局';
function controls(){
  const nextSpeed=nextPace(settings.speed);
  $('pace').innerHTML='<span>电脑</span> <b>'+settings.speed+'×</b>';
  $('pace').setAttribute('aria-label','电脑速度 '+settings.speed+' 倍，点击切换到 '+nextSpeed+' 倍');
  $('historyIcon').innerHTML=icon('history');
  $('seats').innerHTML='<span>'+seatsLabel(s.n)+'<small>你 + '+(s.n-1)+' 位电脑</small></span>'+icon('chevron');
  $('seats').setAttribute('aria-label',seatsLabel(s.n)+'，切换人数或重新开局');
  $('spread').innerHTML=icon('grid')+'看全牌';
  $('spread').setAttribute('aria-label','摊开全部手牌，只有你能看到');
  if(modal==='menu')showMenu(true);
}
function setPace(speed){
  if(!validPace(speed)||speed===settings.speed)return;
  settings.speed=speed;settings.preference=speed;storage.write('speedChoiceR11',speed);
  controls();commands();notice('电脑速度 '+speed+'×'+(speed===.5?' · 慢速':''));
  if(!sheet.open&&s.phase!=='end'&&!g.humanAction()&&(s.p[0].alive||shownOut))schedule();
}
function showMenu(keep=false){
  const choices=PACE.map(rate=>button('speedChoose',rate+'×'+(rate===.5?'<small>慢速</small>':''),'',
    'data-speed="'+rate+'" aria-label="'+rate+' 倍速'+(rate===.5?'，慢速':'')+'" aria-pressed="'+(rate===settings.speed)+'"')).join('');
  open('menu','牌桌菜单',
    '<div class="menuOptions">'+
      button('rules',icon('cards')+'玩法与图鉴')+
      button('history',icon('history')+'查看牌谱')+
      '<div class="speedOptions" role="group" aria-label="电脑速度"><strong>电脑速度</strong><div>'+choices+'</div><p>0.5× 放慢电脑操作，你照常出牌。</p></div>'+
      button('sound',icon(settings.sound?'sound':'silent')+(settings.sound?'关闭音效':'开启音效'),'','aria-pressed="'+settings.sound+'"')+
    '</div><details class="installNote"><summary>添加到手机主屏幕</summary><p>iPhone：在 Safari 点「分享」→「添加到主屏幕」。安卓：在 Chrome 菜单找「安装应用」或「添加到主屏幕」。浏览器提供的选项可能不同。</p><p>横屏更适合看手牌，竖屏也能玩。请联网打开；独立窗口可能需要重新登录，旧标签页的牌局不会同步过去。</p></details><p class="captionText muted">单机牌桌 · 你和 '+(s.n-1)+' 位电脑玩家。打开菜单时暂停。</p>'+
    '<div class="actions">'+(s.phase==='reclaim'?'':cta('seat','换桌重开','ghost'))+cta('close','继续牌局','cool')+'</div>',keep);
}
function notice(msg){
  clearTimeout(noticeID);$('notice').textContent=msg;$('notice').classList.add('on');
  noticeID=setTimeout(()=>$('notice').classList.remove('on'),1600);
}
function cancelTimer(){clearTimeout(timer);timer=0;generation++}
function after(ms,fn){cancelTimer();const guard=generation;timer=setTimeout(()=>{if(generation===guard&&!sheet.open&&!document.hidden&&!paused){timer=0;fn()}},ms)}
let lastBotWaitChanged=true;
function botPace(state,rate,changed){
  const speed=normalMotionPace(rate),beat=interval(state,speed,changed);
  const humanReaction=state.phase==='reaction'&&state.pending.order.includes(0);
  if(!changed||humanReaction)return beat;
  const visible=state.openingHand===STARTING?openingApi.botBeat(beat,{speed,mode:state.event.mode}):beat;
  return rate===.5?visible*2:visible;
}
function schedule(changed=settings.speed===.5?lastBotWaitChanged:true){
  cancelTimer();
  if(paused||sheet.open||document.hidden||!s||intro||s.phase==='end'||g.humanAction())return;
  lastBotWaitChanged=changed;
  after(Math.max(fx.delay(),botPace(s,settings.speed,changed)),()=>commit(()=>g.advanceBots(),true));
}
// Protect only the same press and the controls immediately underneath it.
// A bot may reveal a fresh decision at 180ms; never mute this new prompt.
let gateTimer=0,press=null;
const locked=()=>now()<lock;
function applyGate(){
  const pending=locked(),stock=$('stock');
  const gated=[...$('commands').querySelectorAll('button'),stock];
  for(const btn of gated){
    if(pending&&btn.dataset.act!=='skipOpening'&&!btn.disabled){btn.disabled=true;btn.dataset.resting='1'}
    else if(!pending&&btn.dataset.resting){
      btn.disabled=btn===stock&&(!myTurn()||choosing);delete btn.dataset.resting;
    }
  }
  const left=(intro?intro.total-intro.sent:s.deck.length)+' 张';
  const blocker=intro?'发牌中':choosing?'选目标':stock.disabled?'不可摸':'';
  stock.setAttribute('data-unavailable',blocker);
  stock.setAttribute('aria-label',intro?'牌库，正在发牌':blocker?
    '牌库还剩 '+left+'，'+(choosing?'请先确认目标或返回选牌':'当前不可摸牌'):
    '从牌顶摸牌，还剩 '+left);
}
function protect(ms){
  clearTimeout(gateTimer);lock=ms?now()+ms:0;
  if(ms)gateTimer=setTimeout(function expire(){
    if(locked()){gateTimer=setTimeout(expire,Math.ceil(lock-now())+1);return}
    applyGate();if(byKeys&&document.activeElement===$('current'))focusDesk();
  },ms+1);
}
function start(n,restored=null){
  roundNumber++;heldPress=false;
  const restarted=!!s,refocus=byKeys&&restarted;
  cancelTimer();gesture?.abort(false);removeTarget();closeSheet();
  selected=[];spread=false;fiveMode=false;reclaimId=null;shownOut=false;finishOffered=false;shownChoice=-1;
  fx.clear();mixer.silence();centerKey='';$('notice').classList.remove('on');
  g=restored||MiaoSession.create(n);s=g.s;protect(restarted?280:0);storage.write('seats',n);
  settings.speed=validPace(settings.preference)?settings.preference:1;lastBotWaitChanged=true;
  stagePresentation('play');controls();saveSession();$('scrollHand').scrollLeft=0;
  if(!restored&&!reduced.matches&&!paused&&!document.hidden){
    deal();return;
  }
  render();
  if(restored&&s.phase!=='end'&&s.serial>1)notice('已恢复上一局 · '+n+' 人桌');
  resumeTable();if(refocus||byKeys)focusDesk();
}
function playLabel(face){
  if(!face)return '等待首出';
  return label(face.who)+(face.mode==='defuse'?'自动打出':face.mode==='out'?'出局':face.mode==='nope'?'拦截':face.mode==='reclaim'?'取回':'打出');
}
function showCenter(){
  const center=$('centerPlay'),face=s.face,cs=pickCards(),held=cs.length>0;
  const types=held?cs.map(c=>c.type):face?.faces||[];
  $('stage').classList.toggle('vacant',!types.length);
  center.classList.toggle('shown',!!types.length);
  center.classList.toggle('unplayed',held);
  const sig=(held?'held':face?.num||0)+':'+types.join('.');
  if(sig!==centerKey){
    centerKey=sig;
    center.innerHTML=types.length?types.map((type,i,a)=>card(type,{act:'preview',label:(held?'查看已选手牌：':'查看桌面牌：')+name(type)})
      .replace('--tone:','--shift:'+((i-(a.length-1)/2)*19)+'%;--tilt:'+((i-(a.length-1)/2)*10)+'deg;--tone:')).join(''):
      '<span class="empty">'+icon('paw')+'出牌区</span>';
  }
  const badge=$('playedBy');
  badge.classList.toggle('unstaged',held);
  badge.textContent=held?(s.phase==='favor'?'待交出':cs.length===1?'手牌预览':'预览 · '+(name(picked())||(fiveMode?cs.length+'/5':'已选 '+cs.length+' 张'))):playLabel(face);
  const last=held&&face;
  $('lastPlay').hidden=!last;
  $('message').hidden=!!last;
  if(last){
    const type=face.faces.at(-1),what=face.mode==='play'&&face.faces.length>1?face.faces.length===2?'对子':face.faces.length===5?'五种牌':'三张':name(type);
    $('lastPlay').innerHTML=img(C[type].art)+'<span>上手 · '+label(face.who)+' · '+what+'</span><small>公开弃牌</small>';
  }
  $('ticker').setAttribute('aria-label',(last?$('lastPlay').textContent:lineFor(s.event))+'，查看牌局记录');
}
function status(){
  const who=current(),wait=!intro&&!g.humanAction()&&s.phase!=='end';
  const indicator=$('current');
  indicator.classList.toggle('waiting',wait);
  const q=s.pending;
  feedback?.targets({valid:choosing?g.targets(picked()):[],selected:choosing?aim:null,
    pending:s.phase==='reaction'&&!q.negated?q.target:null,hit:feedbackHit?.event===s.event?feedbackHit.to:null});
  if(feedbackTurn){
    const model=feedbackTurn({intro:!!intro,phase:s.phase,human:g.humanAction(),who:label(who),
      chosen:choosing,target:aim===null?null:label(aim),actor:q?.source===undefined?'出牌者':label(q.source),
      attacked:s.attacked,due:s.due,first:s.turn===1&&s.serial===1,alive:s.p[0].alive});
    indicator.setAttribute('data-feedback',model.tone);
    const headline=intro?model.title+' '+intro.counts[0]+'/'+intro.each:model.title;
    const changeChoice=choosing&&aim!==null&&wideView()&&ask;
    const text=changeChoice?button('wanted','向'+label(aim)+'要「'+name(ask)+'」 · 更改'):
      '<span class="v10-turn-text">'+escapeText(headline)+'</span>'+
      (model.debt?'<span class="v10-turn-debt">欠 '+model.debt+' 回合</span>':'');
    if(indicator.innerHTML!==text)indicator.innerHTML=text;
    return;
  }
  const debt=s.attacked&&s.phase==='turn'?'<span>还欠 '+s.due+' 回合</span>':'';
  const message=intro?'发牌中 · '+intro.counts[0]+'/'+intro.each:
    s.phase==='end'?label(s.winner)+'获胜':
    choosing?(aim===null?($('moreTargets').hidden?'请选择对手':'选对手 · 可横滑'):wideView()&&ask?button('wanted','向'+label(aim)+'要「'+name(ask)+'」 · 更改'):'目标 · '+label(aim)):
    s.phase==='reaction'?(g.humanAction()?'要拦截吗？':'等待回应'):
    s.phase==='favor'?escapeText(NightMarket.actionPerspective(s)||'被索要者选一张牌交给出牌者'):
    s.phase==='alter'?label(who)+'重排中':
    s.phase==='reclaim'?(!who?'从弃牌堆选一张':label(who)+'正在选弃牌'):
    s.phase==='defuse'?(s.actor?label(who)+'正在藏牌':'炸弹放在哪？'):
    (!who?(s.turn===1&&s.serial===1?'你先手':'你的回合'):label(who)+'的回合')+debt;
  if($('current').innerHTML!==message)$('current').innerHTML=message;
}
function board(){
  const who=intro?-1:current(),quench=s.phase==='defuse'&&!s.actor;
  $('arena').classList.toggle('crowded',s.n>5);
  $('stage').classList.toggle('quenched',quench);
  $('splash').hidden=!quench;
  $('opponents').innerHTML=s.p.slice(1).map((p,j)=>{
    const i=j+1,lit=s.phase!=='end'&&i===who&&p.alive,shown=intro?intro.counts[i]:p.h.length;
    return '<div class="opponent'+(lit?' lit':'')+(p.alive?'':' dead')+'" id="seat'+i+'" aria-label="电脑 '+p.name+'，'+(p.alive?shown+' 张手牌':'已出局')+(lit?'，正在行动':'')+'">'+
      '<span class="portrait">'+avatar(i)+'</span><strong>'+p.name+'</strong><b>'+(p.alive?icon('cards')+shown:'出局')+'</b></div>';
  }).join('');
  $('remaining').textContent=(intro?intro.total-intro.sent:s.deck.length)+' 张';
  const bombs=Math.max(0,g.alive()-1-(s.phase==='defuse'?1:0)),deckSize=s.deck.length;
  $('risk').innerHTML=icon('fuse')+'炸弹 <b>'+bombs+(intro?'':' / '+deckSize)+'</b>';
  $('risk').title=intro?'正在发牌':'牌库共 '+deckSize+' 张，其中炸弹 '+bombs+' 张';
  $('stock').disabled=!myTurn()||choosing;
  const text=intro?'按座位轮流发牌':lineFor(s.event);
  if($('message').textContent!==text)$('message').textContent=text;
  feedback?.event(intro?null:s.event.mode);
  showCenter();
  $('self').className='self'+(who===0&&s.phase!=='end'?' lit':'');
  $('self').innerHTML=avatar(0)+'<span>你 <b>'+(intro?intro.counts[0]:s.p[0].h.length)+'</b><small> 张</small></span>';
  $('spread').disabled=!!intro||!s.p[0].h.length;
  status();
}
function resizeHand(){
  const n=hand.children.length;if(!n||!hand.firstElementChild.classList.contains('card'))return;
  const width=$('scrollHand').clientWidth;
  hand.style.setProperty('--rail-cardw',MiaoHand.cap(width)+'px');
  const cardWidth=hand.firstElementChild.offsetWidth;
  const {step,overflow,extent,pad}=MiaoHand.measure(width,cardWidth,n);
  hand.classList.remove('indexed');
  hand.style.width=extent+'px';
  $('scrollHand').classList.toggle('overflowing',overflow);
  Array.from(hand.children).forEach((el,i)=>{
    el.style.setProperty('--x',pad+i*step+'px');
    el.style.setProperty('--tilt','0deg');el.style.setProperty('--drop','0px');
  });
}
function renderHand(freshId){
  if(intro){
    hand.innerHTML=Array.from({length:intro.each},()=>'<button class="card dealing-slot" type="button" aria-hidden="true" disabled tabindex="-1"></button>').join('');
    resizeHand();return;
  }
  const p=s.p[0],h=sorted(),container=$('scrollHand'),scroll=container.scrollLeft;
  if(!h.length){container.classList.remove('overflowing','edge-left','edge-right');hand.style.width='100%';hand.innerHTML='<div class="emptyhand">'+img(p.alive?17:19)+(p.alive?'手里没牌了，轮到时直接摸牌。':'已出局，可观战至最后一位胜出。')+'</div>';return}
  // While a new card is in flight this real, same-sized slot has no face
  // nodes, ink color, or card type. Keep focus on the same button at reveal.
  hand.innerHTML=h.map(c=>stillTurning(c.id)?
    button('pick','','card awaiting-face','data-id="'+c.id+'" aria-label="新牌正在翻面" aria-pressed="false" aria-disabled="true"'):
    card(c.type,{id:c.id,chosen:selected.includes(c.id),act:'pick',cls:c.id===freshId?'fresh':''})).join('');
  resizeHand();container.scrollLeft=scroll;
  if(freshId){
    const el=hand.querySelector('[data-id="'+freshId+'"]');
    if(el&&container.scrollWidth>container.clientWidth){
      const right=container.scrollLeft+container.clientWidth;
      if(el.offsetLeft<container.scrollLeft||el.offsetLeft+el.offsetWidth>right)
        container.scrollLeft=Math.max(0,el.offsetLeft-8);
    }
  }
  reflectScroll();
}
const suggestText=cs=>{
  const k=classify(cs);
  if(fiveMode)return k==='five'?(canUse(k)?'<b>五种牌</b> · 用五张换一张公开弃牌':'不能出：弃牌堆没有可换的牌'):'已选 '+cs.length+'/5 · 选不同牌名';
  if(k&&needsTarget(k)&&!g.targets(k).length)return '对手已没牌，换一张或直接摸牌';
  if(combos[k])return '<b>'+name(k)+'</b> · '+combos[k].hint;
  if(!cs.length){
    if(!s.p[0].h.length)return '摸一张牌，结束这个回合';
    if($('scrollHand').classList.contains('overflowing'))return '<span class="firstMove"><span>点牌再出 · 摸牌结束回合</span><span>左右滑看牌 · 或点「看全牌」</span></span>';
    return globalThis.MiaoGesture?'向上拖牌或点选出牌 · 摸牌结束回合':'点牌抬起，再点出牌 · 不出就摸牌';
  }
  const type=cs[0].type,c=C[type];
  return '<b>'+c.name+'</b> · '+(k?c.hint:type==='nope'?'别人出牌时才能拦截':type==='defuse'?'遇险自动使用，不用单出':type==='wild'?'再选一只普通猫': '再选同名猫或百搭猫');
};
// Keyboard transitions follow the action, not a detached button. A pointer
// immediately gives up this policy so targeting never shifts the touch rail.
let byKeys=false;
const markFocus=el=>byKeys&&el?.dataset?.act?{...el.dataset}:null;
const putFocus=el=>el?.focus?.({preventScroll:true});
function restoreAction(root,mark,first=null){
  if(!byKeys)return;
  const buttons=[...root.querySelectorAll('button')].filter(b=>!b.disabled);
  const same=mark&&buttons.find(b=>['act','id','type','index','num','depth','speed'].every(k=>b.dataset[k]===mark[k]));
  putFocus(same||first||buttons[0]);
}
function focusDesk(){
  if(!byKeys||sheet.open||paused||intro||!g)return;
  if(choosing){putFocus([...$('targetTrack').querySelectorAll('button')].find(b=>Number(b.dataset.index)===aim)||$('targetTrack').firstElementChild);return}
  const buttons=[...$('commands').querySelectorAll('button')];
  if(locked()||s.phase!=='end'&&!g.humanAction()){putFocus($('current'));return}
  if(s.phase==='favor'&&!selected.length){putFocus(hand.firstElementChild);return}
  const action=s.phase==='reaction'?'pass':s.phase==='alter'?'order':s.phase==='defuse'?'place':
      s.phase==='favor'?'give':s.phase==='reclaim'?'reclaim':s.phase==='end'?'finish':canUse(picked())?'play':'draw';
  putFocus(buttons.find(b=>b.dataset.act===action&&!b.disabled)||buttons.find(b=>!b.disabled)||$('current'));
}
function commands(){
  viewChange++;
  const old=document.activeElement;
  const bar=$('commands');
  const wasFocused=byKeys&&(old===$('current')||[...bar.querySelectorAll('button')].includes(old));
  const mark=wasFocused&&markFocus(old);
  writeCommands();applyGate();
  if(!wasFocused||sheet.open)return;
  if(mark&&[...bar.querySelectorAll('button')].some(b=>b.dataset.act===mark.act&&!b.disabled))
    restoreAction(bar,mark);
  else focusDesk();
}
function writeCommands(){
  const act=$('commands'),hint=$('hintline'),cs=pickCards(),key=classify(cs);
  const singleCat=!fiveMode&&cs.length===1&&cats.includes(cs[0].type);
  const inspect=cs.length?button('inspect','牌面说明','inspectLabel','aria-label="牌面说明：'+name(cs[0].type)+'"'):'';
  const info=cs.length?'<span class="teachSelection"><span class="teachCopy">'+(singleCat
    ?'<b>'+name(cs[0].type)+'</b> · 普通猫<span class="teachFix">不能出：再选一张同名猫或百搭猫</span>'
    :suggestText(cs))+'</span>'+inspect+'</span>':suggestText(cs);
  status();
  if(intro){act.innerHTML='<span></span>'+cta('skipOpening','跳过发牌','ghost')+'<span></span>';hint.textContent='每个座位轮流发一张';return}
  const small=(a,t,d=false)=>cta(a,t,'ghost small',d),trace=small('history','牌谱');
  const clear=small('clear','取消',!cs.length);
  if(s.phase==='end'){
    act.innerHTML=small('seat','换人数')+cta('again','再来一局')+small('finish','结算');
    hint.textContent='本局已结束 · '+label(s.winner)+'获胜';return;
  }
  if(!s.p[0].alive){
    act.innerHTML=trace+cta('again','再来一局')+small('speed',settings.speed+'× 倍速');
    hint.textContent='观战中 · 还剩 '+g.alive()+' 位玩家';return;
  }
  if(!g.humanAction()){
    act.innerHTML=trace+cta('wait','等待中','ghost',true)+small('speed',settings.speed+'× 倍速');
    hint.textContent=s.phase==='favor'?(NightMarket.actionPerspective(s)||'等待对手交牌'):
      s.phase==='reaction'?(s.pending.negated?'行动暂时被拦下 · 等其他玩家回应':'牌还没生效 · 正在等否决回应'):
      s.phase==='defuse'?'对手已用泻火 · 藏牌位置不公开':'电脑行动中 · 可查看手牌或调速';return;
  }
  if(choosing){
    const missing=key==='triple'&&!ask;
    act.innerHTML=small('cancel','返回选牌')+cta(missing?'wanted':'commit',missing?'选择牌名':'确认出牌','',aim===null,'play')+small('draw','摸牌',true);
    hint.innerHTML=aim===null?'点名字选目标；不会直接出牌':
      key==='triple'?(ask?button('wanted','向 '+label(aim)+' 要「'+name(ask)+'」 · 更改'):'三张组合 · 还需指定牌名'):
      name(key)+' → '+label(aim)+' · 确认后仍可被否决';
    return;
  }
  switch(s.phase){
    case 'reaction':{
      const q=s.pending;
      act.innerHTML=small('pass','放行')+cta('nope',q.negated?'反'+name('nope'):name('nope'),'hot')+small('info','详情');
      hint.textContent=label(q.source)+'的「'+q.title+'」'+(q.target!==null?' → '+label(q.target):'')+
        (q.negated?' · 反否决可恢复':' · 放行不耗牌');
      break;
    }
    case 'favor':
      act.innerHTML=clear+cta('give','交给'+label(s.pending.source),'',cs.length!==1,'play')+trace;
      hint.innerHTML=cs.length?'<span class="teachSelection"><span>将交出「'+name(cs[0].type)+'」</span>'+inspect+'</span>':escapeText(NightMarket.actionPerspective(s)||'自选一张牌交给出牌者');break;
    case 'defuse':
      act.innerHTML=small('top','牌顶')+cta('place','选位置','cool')+small('bottom','牌底');
      hint.textContent=s.due>1?'已耗 1 张泻火 · 藏好后仍轮到你':'已耗 1 张泻火 · 藏哪里只有你知道';break;
    case 'reclaim':
      act.innerHTML=trace+cta('reclaim','选弃牌','cool')+small('draw','摸牌',true);
      hint.textContent='从公开弃牌堆拿回一张，再继续你的回合';break;
    case 'alter':
      act.innerHTML=trace+cta('order','重排牌顶')+small('info','详情');
      hint.textContent='由你决定接下来的摸牌顺序';break;
    default:
      act.innerHTML=(cs.length||fiveMode?small('clear','取消'):canBuildFive()?small('fiveMode','凑五种'):small('suggest','帮我选牌'))+cta('play','出牌'+(cs.length>1?' ×'+cs.length:''),'',!canUse(key),'play')+cta('draw','摸牌','cool small',false,'draw');
      hint.innerHTML=info;
      if(!cs.length&&!fiveMode&&s.p[0].known.length)hint.innerHTML=button('memory',icon('eye')+' 牌顶已知 '+s.p[0].known.length+' 张 · 点此查看');
      break;
  }
}
function render(freshId){board();renderHand(freshId);commands()}
function updateChosen(){
  hand.querySelectorAll('button').forEach(el=>{
    const chosen=selected.includes(Number(el.dataset.id));
    el.classList.toggle('chosen',chosen);el.setAttribute('aria-pressed',String(chosen));
    if(chosen&&!el.querySelector('.choice'))el.insertAdjacentHTML('beforeend','<span class="choice">'+icon('check')+'</span>');
    else if(!chosen)el.querySelector('.choice')?.remove();
  });
  showCenter();commands();
}
function handDetail(id){
  if(stillTurning(id))return 'busy';
  const c=s.p[0].h.find(c=>c.id===id);if(!c)return 'invalid';
  preview(c.type);return null;
}
function choose(id){
  if(stillTurning(id))return 'busy';
  fx.clear('deal');
  const c=s.p[0].h.find(c=>c.id===id);if(!c)return;
  if(choosing||!myTurn()&&!(g.humanAction()&&s.phase==='favor'))return handDetail(id);
  if(fiveMode){
    const adding=!selected.includes(id);
    if(adding&&pickCards().some(a=>a.type===c.type)){notice('五种牌不能重复牌名');return}
    if(adding&&selected.length>=5){notice('已经选五张，可以出牌或收回一张');return}
    setPicked(adding?[...selected,id]:selected.filter(k=>k!==id));return;
  }
  const next=MiaoHand.toggle(sorted(),selected,id,s.phase==='favor');
  if(next===selected){
    if(selected.length===3&&!sheet.open)notice('最多选三张，请先收回一张');
    return;
  }
  setPicked(next);
}
function enterFive(){
  if(!canBuildFive())return;
  fiveMode=true;updateChosen();sound('tap');
}
function clearSelection(){
  const was=fiveMode;fiveMode=false;
  const err=setPicked([]);
  if(was&&err==='no_change')updateChosen();
}
function hint(){
  if(!myTurn()||choosing)return;
  fx.clear('deal');
  fx.clear('draw-reveal');
  const tip=suggestion(g);selected=tip.ids;
  updateChosen();sound('tap');
  const el=hand.querySelector('[data-id="'+selected[0]+'"]');
  if(el)$('scrollHand').scrollLeft=el.offsetLeft-18;
  if(tip.ids.length)notice((tip.message?tip.message+' · ':'')+'已选牌，点「出牌」才打出');
  else if(tip.message)notice(tip.message);
}
function rect(el){return el?.getBoundingClientRect()}
function seat(i){return rect(i?$('seat'+i).querySelector('.portrait'):$('self').querySelector('img'))}
function deal(){
  const each=s.openingHand||STARTING;
  const script=openingApi.plan(s.n,{cardsPerSeat:each,reduced:reduced.matches});
  if(!script.end){render();resumeTable();return}
  const scene={each,total:s.deck.length+s.n*each,sent:0,counts:Array(s.n).fill(0),arrivals:new Set(),lane:null};
  intro=scene;stagePresentation('deal');render();$('scrollHand').scrollLeft=0;sound('deal');
  if(byKeys)putFocus($('commands').querySelector('[data-act="skipOpening"]'));
  scene.lane=openingApi.opening(script,{
    start(step){
      const slot=step.seat===0?hand.children[step.card]:null;
      if(!fx.dealOne(rect($('stock')),step.seat===0?rect(slot):seat(step.seat),step.duration))return false;
      scene.sent++;$('remaining').textContent=(scene.total-scene.sent)+' 张';
      viewChange++;
      // Arrival is presentation only. The complete valid game was committed
      // once by the explicit start, and survives refresh or a skipped intro.
      const handle=setTimeout(()=>{
        scene.arrivals.delete(handle);if(intro!==scene)return;
        scene.counts[step.seat]++;
        if(slot){
          const c=sorted()[step.card],face=C[c.type];
          slot.setAttribute('data-type',c.type);slot.setAttribute('data-length',String(face.name.length));
          slot.style.setProperty('--tone',face.color);slot.innerHTML=cardFace(c.type,false);
          slot.classList.add('dealing-shown');
          slot.removeAttribute('aria-hidden');slot.setAttribute('aria-label',face.name);
        }
        board();viewChange++;
      },step.duration);
      scene.arrivals.add(handle);return true;
    },
    complete(reason){
      if(intro!==scene)return;
      for(const timer of scene.arrivals)clearTimeout(timer);
      intro=null;fx.clear('opening');stagePresentation('play');viewChange++;
      if(reason!=='landed')protect(200);
      render();resumeTable();if(byKeys)focusDesk();
    }
  });
}
reduced.addEventListener?.('change',()=>{if(reduced.matches){intro?.lane?.finish('reduced');mixer.silence()}});
function effects(e,source,from,freshId){
  const {mode,who}=e,speed=normalMotionPace(settings.speed),beat=interval(s,speed,true);
  // Intent was highlighted while choosing / awaiting a veto. The trajectory
  // is restricted to effects that actually resolved against the target.
  const outcome=feedbackOutcome?.(e,source);
  if(feedback){
    feedback.clear();
    feedbackHit=outcome?{event:e,to:outcome.to}:null;
    if(outcome){
      status();
      feedback.impact(outcome,seat,!reduced.matches,speed);
    }
  }
  // Only a geometrically valid human throw can schedule a release/clack.
  // Bots and reduced-motion sessions retain the original one-shot foley.
  let synced=false;
  if(reduced.matches){sound(mode);return}
  if(mode!=='play'||who)sound(mode);
  const ticker=$('ticker');
  const stock=rect($('stock')),pile=$('centerPlay'),params={mode,speed,beat};
  const fromBottom=source?.key==='bottom',drawOrigin=fromBottom?fx.bottomOrigin(stock):stock;
  const send=(origin,dest,el=null,type=null)=>{
    if(origin&&dest)fx.fly([{source:origin,dest,target:el,type,kind:'draw'}],params);
  };
  const pickup=origin=>{
    const card=hand.querySelector('[data-id="'+freshId+'"]');
    send(origin,rect(card),card,card?.dataset?.type);
  };
  if(e.faces.length){
    const cards=[...pile.children].filter(el=>el.classList.contains('card'));
    const items=cards.map((el,i)=>{
      const origin=mode==='out'||mode==='defuse'&&!i?drawOrigin:
        who?seat(who):(!from[i]?.inHand&&mode==='play'?seat(0):from[i]||seat(0));
      return {source:origin,dest:rect(el),target:el,type:e.faces[i],angle:5+(i-(cards.length-1)/2)*12,
        fromHand:mode==='play'&&!who&&!!from[i]?.inHand};
    });
    fx.fly(items,{...params,onThrow:timing=>{synced=true;mixer.play('throw',settings.speed,timing)}});
  }
  if(mode==='play'&&!who&&!synced)sound(mode);
  if(mode==='draw'){
    if(!who){
      const target=hand.querySelector('[data-id="'+freshId+'"]');
      // renderHand has already centered the arriving slot at this point.
      // A queued programmatic scroll event at that same offset is harmless.
      if(incoming?.event===e)incoming.left=$('scrollHand').scrollLeft;
      const reveal=()=>{
        if(incoming?.event!==e)return;
        incoming=null;
        if(s.event!==e)return;
        const type=s.p[0].h.find(c=>c.id===freshId)?.type,c=C[type];
        if(c&&target?.isConnected){
          target.setAttribute('data-type',type);
          target.setAttribute('data-length',String(c.name.length));
          target.style.setProperty('--tone',c.color);
          target.innerHTML=cardFace(type,true);
          target.setAttribute('aria-label',name(type)+'，'+c.hint);
          target.removeAttribute('aria-disabled');
          target.classList.remove('awaiting-face');
          target.classList.add('fresh');
        }
        $('message').textContent=e.text;
        if($('lastPlay').hidden)ticker.setAttribute('aria-label',e.text+'，查看牌局记录');
      };
      if(!fx.receive({source:stock,dest:rect(target),target,fromBottom,stock,onReveal:reveal},params))reveal();
    }else{
      send(drawOrigin,seat(who));
      if(fromBottom)fx.bottomCue(stock,speed);
    }
  }else if(mode==='gift'||mode==='steal'){
    const donor=mode==='gift'?who:source?.target,recipient=mode==='gift'?source?.source:who;
    if(donor!=null&&recipient!=null){
      if(recipient===0)pickup(seat(donor));
      else send(!donor&&from.length?from[0]:seat(donor),seat(recipient));
    }
  }else if(mode==='reclaim'&&!who)pickup(rect(pile));
  else if(mode==='shuffle')fx.mix($('stock'),stock,speed);
  else if(mode==='insert')send(seat(who),stock);
  if(fromBottom&&(mode==='out'||mode==='defuse'))fx.bottomCue(stock,speed);
  const title={defuse:'泻火！',out:'砰！',nope:(s.pending?.negated?'':'反')+name('nope')+'！',attack:'连打 ×'+s.due}[mode];
  if(title){
    const a=rect($('stock')),b=rect(pile),t=rect(ticker);
    fx.flourish({...params,title,pile:rect(pile),topOfMessage:t?.top,bottomOfLabel:Math.max(a?.bottom,b?.bottom)+8});
  }
  ticker.classList.remove('flash');void ticker.offsetWidth;ticker.classList.add('flash');
}
// One set of checks for pointer, keyboard and the optional player tools.
// These functions are deliberately synchronous: a selection cannot change
// between validating it and capturing the cards for the flight animation.
function setPicked(ids){
  // Shared by keyboard, taps, drag gestures and the optional player tools.
  // Other slots, a second draw on debt and fresh reactions stay usable.
  if(paused||document.hidden||locked()||ids.some(stillTurning))return 'busy';
  if(choosing||!g.humanAction()||!['turn','favor'].includes(s.phase)||sheet.open&&modal!=='spread')return 'unavailable';
  const cards=ids.map(id=>s.p[0].h.find(c=>c.id===id)),build=fiveMode||ids.length>=4;
  if(cards.some(c=>!c)||new Set(ids).size!==ids.length||ids.length>5||ids.length>1&&s.phase==='favor')return 'invalid';
  if(build?(s.phase!=='turn'||!s.fiveEnabled||new Set(cards.map(c=>c.type)).size!==cards.length||
      cards.some(c=>c.type==='bomb')):ids.length>1&&!match(cards))return 'invalid';
  if(ids.length===selected.length&&ids.every(id=>selected.includes(id)))return 'no_change';
  fx.clear('deal');fx.clear('draw-reveal');fiveMode=build;selected=ids.slice();updateChosen();sound('tap');
  if(modal==='spread')showSpread(true);
  return null;
}
function submit(kind,{target=null,wanted=null,stop,order,at,discardId}={}){
  if(paused||document.hidden||locked())return 'busy';
  if(!g.humanAction())return 'unavailable';
  if(sheet.open&&!(kind==='reorder'&&modal==='order'||kind==='hide'&&modal==='place'||kind==='reclaim'&&modal==='reclaim'))return 'unavailable';
  let perform;
  switch(kind){
    case 'play':{
      const k=picked();
      if(!myTurn()||!canUse(k))return 'unavailable';
      if(needsTarget(k)?!g.targets(k).includes(target):target!==null)return 'invalid';
      if(k==='triple'?!keys.slice(1).includes(wanted):wanted!==null)return 'invalid';
      if(choosing&&(aim!==null&&aim!==target||ask!==null&&ask!==wanted))return 'invalid';
      perform=()=>g.play(selected,target,wanted);break;
    }
    case 'draw':
      if(!myTurn()||choosing)return 'unavailable';
      perform=()=>g.draw();break;
    case 'react':
      if(s.phase!=='reaction'||g.responder()!==0||typeof stop!=='boolean')return 'unavailable';
      perform=()=>g.react(0,stop);break;
    case 'give':
      if(s.phase!=='favor'||selected.length!==1)return 'unavailable';
      perform=()=>g.gift(selected[0]);break;
    case 'reclaim':
      if(s.phase!=='reclaim'||!g.reclaimOptions().some(c=>c.id===discardId))return 'invalid';
      perform=()=>g.reclaim(discardId);break;
    case 'reorder':
      if(s.phase!=='alter'||modal!=='order')return 'unavailable';
      if(!Array.isArray(order)||order.length!==s.pending.top.length||new Set(order).size!==order.length||
        order.some(id=>!s.pending.top.some(c=>c.id===id)))return 'invalid';
      perform=()=>g.alter(order);break;
    case 'hide':
      if(s.phase!=='defuse')return 'unavailable';
      if(!Number.isInteger(at)||at<0||at>s.deck.length)return 'invalid';
      perform=()=>g.insert(at);break;
    default:return 'invalid';
  }
  return commit(perform)?null:'unavailable';
}
function commit(fn,bot=false){
  if((!bot&&now()<lock)||(bot&&g.humanAction())||s.phase==='end')return false;
  const rail=!bot&&selected.length?rect($('scrollHand')):null;
  const from=selected.map(id=>{
    if(!bot&&gestureOrigin?.id===id)return gestureOrigin.rect;
    const el=hand.querySelector('[data-id="'+id+'"]'),b=rect(el);
    if(!b)return;
    // Offscreen hand slots fall back to an ordinary seat-origin animation.
    // A real throw starts at the selected card's last visible pose.
    const inHand=!!(el?.offsetWidth&&rail&&b.left+b.width>rail.left+3&&b.left<rail.left+rail.width-3);
    return {left:b.left,top:b.top,width:b.width,height:b.height,faceWidth:el?.offsetWidth,
      faceTilt:Number.parseFloat(el?.style?.getPropertyValue?.('--tilt'))||0,inHand};
  });
  const prev=s.serial,source=s.pending,oldHand=new Set(s.p[0].h.map(c=>c.id));
  gesture?.abort(false);
  if(!fn()){if(!bot)notice('此刻不能这样出牌');else schedule();return false}
  const refocus=byKeys&&(!bot||document.activeElement===$('current'));
  cancelTimer();fx.clear('deal');fx.clear('cue');fx.clear('draw-reveal');
  removeTarget();closeSheet();saveSession();
  selected=[];spread=false;fiveMode=false;reclaimId=null;
  const e=s.event,changed=prev!==s.serial,fresh=s.p[0].h.find(c=>!oldHand.has(c.id))?.id;
  if(!bot)protect(260);
  else if(g.humanAction())protect(0);
  if(changed)fx.clear('shuffle-deck');
  if(changed&&fresh&&e.mode==='draw'&&e.who===0&&!reduced.matches){
    incoming={event:e,id:fresh,line:source?.key==='bottom'?'你从牌底摸了一张牌':'你摸了一张牌'};
  }
  render(fresh);if(changed)effects(e,source,from,fresh);if(refocus)focusDesk();

  if(s.phase==='end')after(790,finish);
  else if(!s.p[0].alive&&!shownOut)after(800,eliminated);
  else if(s.phase==='alter'&&!s.actor)order();
  else if(s.phase==='reclaim'&&g.humanAction())openReclaim();
  else if(changed&&e.mode==='peek'&&e.who===0)memory();
  else if(s.phase!=='defuse'||s.actor)schedule(changed);
  return true;
}
function open(which,title,html,keep=false){
  fx.clear('draw-reveal');viewChange++;cancelTimer();const y=paper.scrollTop;
  const replace=byKeys&&sheet.open,anchor=replace&&which===modal?markFocus(document.activeElement):null;
  modal=which;paper.dataset.view=which;
  paper.innerHTML='<div class="sheetHead"><h2 id="sheetTitle">'+title+'</h2>'+button('close',icon('close'),'close','aria-label="关闭"')+'</div><div class="sheetBody">'+html+'</div>';
  $('notice').classList.remove('on');
  if(!sheet.open){sheet.showModal();nav.push()}
  paper.scrollTop=keep?y:0;
  if(replace)restoreAction(paper,anchor);
}
function dismiss(fromBack=false){
  if(!sheet.open)return;
  if(spread&&modal==='preview'&&!fromBack){showSpread();return}
  closeSheet();spread=false;resumeTable();
}
const quips={
  bomb:'嘴上说不要，火都撩起来了。',
  defuse:'忍着点，我正攒最后一滴。',
  nope:'鱼可以留下，嘴拿开。'
};
function preview(type){
  if(!C[type])return;
  detailType=type;
  const extra=type==='bomb'?'牌顶、牌底都有可能遇到。':type==='defuse'?'保留至少一张更安全。同名牌也能用来组对子。':
    type==='wild'||cats.includes(type)?'对子随机拿一张，三张可以点名索取。':'同名的两张或三张还能打组合，不再执行原有效果。';
  open('preview',name(type),'<div class="heroCard">'+card(type)+'</div>'+(quips[type]?'<p class="flavor">“'+quips[type]+'”</p>':'')+'<p>'+C[type].note+'</p><p class="muted">'+extra+'</p><div class="actions">'+cta('close',spread?'返回手牌':'知道了','cool')+'</div>');
}
function showSpread(keep=false){
  spread=true;
  let can=!choosing&&(myTurn()||s.phase==='favor'&&g.humanAction()),cs=pickCards();
  let grid='<div class="gallery">'+sorted().map(c=>card(c.type,{id:c.id,chosen:selected.includes(c.id),act:can?'pick':'preview'})).join('')+'</div>';
  let footer=can?'<p class="captionText">'+(cs.length?button('inspect','牌面说明：'+name(cs[0].type)):'选好后回到牌桌出牌，仅你自己能看到')+'</p>':'<p class="captionText">点任意一张牌，查看大图和玩法</p>';
  open('spread','我的手牌 · '+s.p[0].h.length+' 张',grid+footer+'<div class="actions stick">'+cta('close','回到牌桌'+(cs.length?' · 已选 '+cs.length+' 张':''),'cool')+'</div>',keep);
}
function showSeats(n=s.n,keep=false){
  stagedSeats=n;
  const options=Array.from({length:7},(_,i)=>button('number',i+2,'','data-num="'+(i+2)+'" aria-pressed="'+(n===i+2)+'" aria-label="'+(i+2)+' 人局"')).join('');
  const total=(n<4?44:n===8?111:67)+n-1,deck=total-STARTING*n;
  open('seat','选择人数','<div id="watchList">'+Array.from({length:n},(_,i)=>avatar(i)).join('')+
    '</div><div class="seatinfo"><h3>你 + '+(n-1)+' 位电脑玩家</h3><div class="muted">单机牌桌 · 选的是总人数</div></div><div class="seatrow">'+options+'</div><p class="captionText">每人 '+STARTING+' 张手牌 · 牌库 '+deck+' 张 · 炸弹 '+(n-1)+' 张</p>'+
    (s.phase!=='end'?'<p class="muted captionText">新开一局会结束当前这一局。</p>':'')+
    '<div class="actions">'+cta('close','取消','ghost')+cta('restart','开始 '+n+' 人局')+'</div>',keep);
}
function tapPlay(){
  if(!myTurn()||locked()||choosing)return;
  const key=picked();if(!canUse(key))return;
  if(needsTarget(key)){beginTarget();return}
  submit('play');
}
function removeTarget(){
  if(!choosing)return;
  choosing=false;aim=null;ask=null;
  $('targetRail').hidden=true;$('targetTrack').innerHTML='';
  if(!sheet.open)nav.release();
}
function cancelTarget(){
  if(!choosing)return;
  removeTarget();$('stock').disabled=!myTurn();commands();
  if(byKeys)putFocus($('play'));
}
function beginTarget(){
  const key=picked();
  if(choosing||!needsTarget(key)||!myTurn())return;
  const choices=g.targets(key);if(!choices.length)return;
  const refocus=byKeys&&document.activeElement?.id==='play';
  choosing=true;aim=null;ask=null;nav.push();
  $('targetTrack').innerHTML=choices.map(i=>button('aim','<span>'+label(i)+'</span>','','data-index="'+i+'" aria-pressed="false" aria-label="选 '+label(i)+'，'+s.p[i].h.length+' 张手牌"')).join('');
  $('targetRail').hidden=false;$('stock').disabled=true;
  $('targetTrack').scrollLeft=0;measureTargets();commands();
  if(refocus)putFocus($('targetTrack').firstElementChild);
}
function targetPress(i){
  if(!choosing||!g.targets(picked()).includes(i))return;
  aim=i;
  const track=$('targetTrack');
  for(const el of track.querySelectorAll('button')){
    const on=Number(el.dataset.index)===aim;
    el.setAttribute('aria-pressed',String(on));
    if(on){
      const a=rect(el),b=rect(track);
      if(a.left<b.left)track.scrollLeft+=a.left-b.left;
      if(a.right>b.right)track.scrollLeft+=a.right-b.right;
    }
  }
  commands();sound('tap');
}
function measureTargets(){
  if(!choosing)return;
  const track=$('targetTrack'),btn=$('moreTargets');
  btn.hidden=true;
  btn.hidden=track.scrollWidth<=track.clientWidth+1;
  updateArrow();
}
function updateArrow(){
  if(!choosing||$('moreTargets').hidden)return;
  const track=$('targetTrack'),btn=$('moreTargets');
  const back=track.scrollWidth-track.scrollLeft<=track.clientWidth+2;
  btn.textContent=back?'‹':'›';btn.setAttribute('aria-label',back?'看前面的对手':'看后面的对手');
}
function moreTargets(){
  const track=$('targetTrack'),back=track.scrollWidth-track.scrollLeft<=track.clientWidth+2;
  const options={left:back?0:track.scrollLeft+Math.max(80,track.clientWidth-51),behavior:reduced.matches?'instant':'smooth'};
  if(track.scrollTo)track.scrollTo(options);else track.scrollLeft=options.left;
}
function wanted(){
  if(!choosing||picked()!=='triple'||aim===null)return;
  const list=keys.slice(1).map(t=>button('request',name(t),'','data-type="'+t+'" aria-pressed="'+(ask===t)+'"')).join('');
  open('wanted','向'+label(aim)+'要哪张牌？','<p>指定牌名；对手没有就落空。选完还需确认出牌。</p><div class="askgrid">'+list+'</div><div class="actions">'+cta('close','返回牌桌','ghost')+'</div>');
}
function takeRequest(type){
  if(modal!=='wanted'||!choosing||picked()!=='triple'||!keys.slice(1).includes(type))return;
  ask=type;closeSheet();commands();if(byKeys)putFocus($('play'));sound('tap');
}
function commitTarget(){
  const k=picked();
  if(!myTurn()||!choosing||aim===null||!g.targets(k).includes(aim)||k==='triple'&&!ask)return;
  submit('play',{target:aim,wanted:ask});
}
function activeInfo(){
  if(s.phase==='reaction'){
    const q=s.pending,t=q.target!==null?'，目标是 '+label(q.target):'';
    const title=q.negated?'反'+name('nope'):name('nope');
    open('reaction',title+'还是放行？','<p>'+label(q.source)+'出了「'+q.title+'」'+t+'。</p><p>'+escapeText(actionEffect(s,q))+'。</p><p>'+(q.negated?'这次行动已被拦下。再用一张「'+name('nope')+'」就能恢复原效果。':'打出'+name('nope')+'可以拦下这次行动。放行则不消耗手牌。')+'</p><p class="muted">没有倒计时。其他对手仍可以回应。</p><div class="actions">'+cta('close','返回选择','cool')+'</div>');
  }else if(s.phase==='alter')preview('alter');
}
function memory(){
  if(!s.p[0].known.length)return;
  open('memory','你知道的牌顶','<p>仅你可见。左起第一张就是下一张。</p><div class="look">'+s.p[0].known.map((c,i)=>'<div>'+card(c.type)+'<span class="orderMark">'+(i===0?'牌顶':'第 '+(i+1)+' 张')+'</span></div>').join('')+'</div><div class="actions">'+cta('close','继续出牌','cool')+'</div>');
}
function place(initial=0){
  if(s.phase!=='defuse'||s.actor)return;
  shownChoice=s.serial;const n=s.deck.length;depth=0;
  open('place','把炸弹藏回去','<div class="results">'+img(1)+'<div><strong>已用掉一张泻火</strong>对手不知道你放在哪里。'+(s.due>1?'注意，下一回合还是你。':'')+'</div></div>'+
    '<p class="depth" id="depthText"></p><input class="range" aria-label="距牌顶的张数" type="range" id="depth" min="0" max="'+n+'" value="0" step="1">'+
    '<div class="choiceButtons">'+button('depth','牌顶','','data-depth="0"')+button('depth','中间','','data-depth="'+Math.floor(n/2)+'"')+button('depth','牌底','','data-depth="'+n+'"')+'</div><div class="actions">'+cta('insert','确认藏牌','cool')+'</div>');
  showDepth(initial);
}
function showDepth(d){
  if(depth!==d)viewChange++;depth=d;$('depth').value=String(d);
  $('depthText').textContent=d===0?'牌顶 · 下一张就是它':d===s.deck.length?'牌底 · 最后一张':'从上往下第 '+(d+1)+' 张';
}
function order(keep=false){
  if(s.phase!=='alter'||s.actor)return;
  shownChoice=s.serial;if(!keep)reorder=[];
  const top=s.pending.top;
  const options=top.map(c=>{
    const i=reorder.indexOf(c.id),placed=i>=0;
    const caption=placed?(i===0?'下次摸到':'第 '+(i+1)+' 张'):'待选';
    return button('reorder',card(c.type)+'<span class="orderMark"><b class="orderRank" aria-hidden="true">'+
      (placed?i+1:'＋')+'</b><span>'+caption+'</span></span>','orderOption'+(placed?' sorted':''),
      'data-id="'+c.id+'" aria-pressed="'+placed+'" aria-label="'+name(c.type)+'，'+
      (placed?caption+'，再点取消':'待选，点此排在第 '+(reorder.length+1)+' 张')+'"');
  }).join('');
  const sequence=reorder.map(id=>name(top.find(c=>c.id===id).type));
  const ready=sequence.length===top.length;
  const preview=sequence.length?sequence.map((t,i)=>'<span class="seqToken"><b>'+(i+1)+'</b>'+t+'</span>').join('<span class="seqArrow" aria-hidden="true">›</span>'):'<span>还没选择</span>';
  open('order','改写未来 · 重排牌顶','<p class="orderInstruction"><strong>先点的牌先摸。</strong> 依次点 '+top.length+' 张；再点已选牌可取消。</p>'+
    '<div class="look orderChoices" role="group" aria-label="按摸牌顺序点选">'+options+'</div>'+
    '<p class="orderSequence" aria-live="polite"><strong>摸牌顺序</strong> '+preview+'</p>'+
    '<div class="choiceButtons orderUtilities">'+button('resetOrder','清空选择','',!sequence.length?'disabled':'')+button('unchanged','保持原序')+'</div>'+
    '<div class="actions orderConfirm">'+cta('rearrange',ready?'确认这个顺序':'还要选 '+(top.length-sequence.length)+' 张','',!ready)+'</div>',keep);
}
function discardChoices(){
  const byType=new Map();
  for(const c of g.reclaimOptions()){
    const group=byType.get(c.type);
    if(group)group.count++;
    else byType.set(c.type,{id:c.id,type:c.type,count:1});
  }
  return [...byType.values()];
}
function openReclaim(keep=false){
  if(s.phase!=='reclaim'||!g.humanAction())return;
  shownChoice=s.serial;
  const choices=discardChoices();
  if(!choices.some(x=>x.id===reclaimId))reclaimId=null;
  const grid=choices.map(c=>button('reclaimPick',card(c.type),
    reclaimId===c.id?'chosen':'','data-id="'+c.id+'" aria-pressed="'+(c.id===reclaimId)+'" aria-label="选 '+name(c.type)+'"')).join('');
  const text=reclaimId===null?'选一张，确认后拿回手牌。':'已选「'+name(choices.find(c=>c.id===reclaimId).type)+'」 · 确认后拿回手牌。';
  open('reclaim','弃牌堆选一张','<p>'+text+'</p><div class="gallery reclaimGallery">'+grid+'</div>'+
    '<div class="actions stick">'+cta('reclaimConfirm','确认取回','cool',reclaimId===null)+'</div>',keep);
}
function stamps(){
  return '<h3>今夜集章 · '+s.stamps.length+'/4</h3><div class="stamps">'+[['save','guard','泻火'],['counter','close','反制'],['combo','cards','巧取'],['last','cup','守擂']].map(([k,ic,title])=>'<span class="'+(s.stamps.includes(k)?'earned':'')+'">'+icon(ic)+title+'</span>').join('')+'</div>';
}
function history(){
  open('history','第 '+s.turn+' 回合 · '+g.alive()+' 人在场',stamps()+'<p class="historyGuide"><strong>最新在上</strong><span>上滑或向下滚动，看更早记录 ↓</span></p>'+s.log.map(e=>'<div class="historyRow">'+(e.faces.length?img(C[e.faces.at(-1)].art):avatar(e.who))+'<span>'+escapeText(e.text)+'</span><i>#'+e.turn+'</i></div>').join(''));
}
function finish(){
  if(s.phase!=='end')return;
  finishOffered=true;const win=s.winner===0;
  if(win)sound('win');
  open('finish',win?'今晚你守住了夜市！':'本局结束','<div class="results">'+img(win?18:19)+'<div><strong>'+label(s.winner)+'获胜</strong>'+s.n+' 人局 · '+s.turn+' 回合<br>你排第 '+(win?1:s.n-s.dead.indexOf(0))+' 名</div></div>'+
    stamps()+'<div class="actions">'+cta('seat','换人数','ghost')+cta('again','再来一局')+'</div><p class="captionText">'+button('history','查看本局牌谱')+'</p>');
}
function eliminated(){
  if(s.phase==='end'||s.p[0].alive)return;shownOut=true;
  open('eliminated','引线烧到头了！','<div class="results">'+img(19)+'<div><strong>你的泻火用完了</strong>还有 '+g.alive()+' 位对手在场。可以继续看，也可以直接开新局。</div></div>'+
    '<div class="actions">'+cta('close','继续观战','ghost')+cta('again','再来一局')+'</div>');
}
function rules(){
  const n=s.n,each=s.openingHand||STARTING;
  open('rules','喵局怎么玩？',
    '<div class="results">'+img(0)+'<div><strong>别摸到炸弹！</strong>有泻火就能化险为夷，没泻火就出局。坚持到最后的猫获胜。</div></div>'+
    '<h3>轮到你，先出牌，再摸牌</h3><p>点牌抬起，点「出牌」确认。也可先提起牌，再拖到桌面框内松手；需要目标的牌仍要选人。再点同一张可以收回，点「取消」全部放下。需要目标时，先选对手再确认，选人时点「返回选牌」可保留已选手牌。可以连续出牌，也可以一张都不出。点「摸牌」结束一个回合。跳过可以免摸一次。</p><p><b>'+name('attack')+'</b>让下家连打两回合，<b>'+name('target')+'</b>让你选的对手连打两回合，自己都不用摸牌。<b>'+name('bottom')+'</b>从牌库最底摸一张并结束当前回合。</p>'+
    '<p>点选后桌上出现手牌预览，预览不等于已出牌。点预览、放大镜或长按手牌能看大图和用法。手牌一排放得下时，可横滑同名牌连选；上滑抬起、下滑收回。牌多时左右滑动改为翻看，也可点「看全牌」。点桌上的消息看牌谱。右上角「菜单」可调音效和 0.5×、1×、2×、4× 电脑速度（默认 1×），点人数换桌。</p>'+
    '<h3>同名牌，不只普通猫能组合</h3><p>只选一张行动牌，就用它自己的技能。选同名两张或三张，改用组合效果，不叠加原技能。</p><p><b>两张同名：</b>选一位对手随机拿走一张。<br><b>三张同名：</b>点名索取一种牌，猜错就落空。<br>先后点选手里的同名牌即可。百搭猫只代替普通猫，不能代替功能牌。</p>'+
    (s.fiveEnabled?'<h3>五种牌</h3><p>选五张不同牌名，可以混合技能牌和普通猫。百搭猫按自己的牌名算，不能顶替其他名字。确认出牌并通过否决后，从公开弃牌堆取回一张。泻火可取，炸弹和本次付出的五张不可取；没有可取牌就不能打。</p>':'')+
    '<h3>'+name('nope')+'与叠加攻击</h3><p>行动牌或组合生效前都能拦截。为方便单机操作，从出牌者的下家起依次询问持有'+name('nope')+'的人。再打一张'+name('nope')+'可抵消上一张'+name('nope')+'。轮到你回应时没有倒计时。正常摸牌、炸弹和泻火不能拦。</p>'+
    '<p>被攻击后还欠 2 回合，打出「'+name('attack')+'」就把 4 回合转给下家；若已经完成 1 回合，转给下家的是 3 回合。跳过或泻火只结清一次。</p>'+
    '<h3>本桌 '+n+' 人 · 你和 '+(n-1)+' 位电脑玩家</h3><p>每人先拿 1 张泻火，再领 '+(each-1)+' 张。剩下的牌和 '+(n-1)+' 张炸弹洗成牌库。你先手，对手按座位轮换。</p>'+
    '<p class="muted">本作支持 2 至 8 人。根据人数分组，2–3 人使用 44 张常规牌，4–7 人 67 张，8 人 111 张，另加入比人数少一张的危险牌。单机模式不含真人联机。浏览器允许时，本标签页刷新可续局或重看结算。确认开新桌才会覆盖旧局。</p>'+
    stamps()+'<p class="muted">泻火、成功反制、用组合拿牌或赢到最后，都能点亮对应印章。集章不影响胜负。</p>'+
    '<h3>牌面图鉴 · 本局用量</h3>'+keys.map(k=>'<div class="ruleitem"><div>'+card(k)+'</div><div><h3>'+name(k)+' <small>×'+(k==='bomb'?n-1:count(k,n))+'</small></h3><p>'+C[k].note+'</p></div></div>').join('')+
    '<footer>喵局 · 炸弹夜市｜原创夜市场景、角色和插画。抽牌避险机制参考 <a href="'+ruleRef+'" target="_blank" rel="noopener noreferrer">Party Pack 规则说明</a>。非官方作品。</footer><div class="actions">'+cta('close','回到牌桌','cool')+'</div>');
}
function act(el){
  const a=el.dataset.act,d=el.dataset;
  if(el.isConnected===false||el.disabled||!a||sheet.open&&!sheet.contains(el))return;
  if(presentation==='setup'){
    if(a==='lobbySeat'&&+d.num>=2&&+d.num<=8)lobby(+d.num,true);
    else if(a==='begin'){unlock();start(stagedSeats)}
    return;
  }
  if(intro){if(a==='skipOpening')intro.lane?.finish('skip');return}
  if(now()<lock&&(el.closest('#commands')||a==='draw'||a==='pick'||a==='preview'||a==='again'))return;
  unlock();
  switch(a){
    case 'pick':choose(+d.id);break;
    case 'draw':submit('draw');break;
    case 'play':tapPlay();break;
    case 'aim':targetPress(+d.index);break;
    case 'cancel':cancelTarget();break;
    case 'more':if(choosing)moreTargets();break;
    case 'wanted':wanted();break;
    case 'request':takeRequest(d.type);break;
    case 'commit':commitTarget();break;
    case 'info':activeInfo();break;
    case 'menu':showMenu();break;
    case 'dismissTip':dismissTurnHint();if(byKeys)putFocus($('seats'));break;
    case 'pass':case 'nope':submit('react',{stop:a==='nope'});break;
    case 'give':submit('give');break;
    case 'order':order();break;
    case 'reorder':if(modal==='order'){const id=+d.id;reorder=reorder.includes(id)?reorder.filter(c=>c!==id):[...reorder,id];order(true)}break;
    case 'resetOrder':order();break;
    case 'unchanged':if(modal==='order')submit('reorder',{order:s.pending.top.map(c=>c.id)});break;
    case 'rearrange':submit('reorder',{order:reorder});break;
    case 'place':place(Math.floor(s.deck.length/2));break;
    case 'top':place(0);break;
    case 'bottom':place(s.deck.length);break;
    case 'depth':if(modal==='place')showDepth(+d.depth);break;
    case 'insert':if(modal==='place')submit('hide',{at:depth});break;
    case 'memory':memory();break;
    case 'preview':preview(d.type);break;
    case 'inspect':if(pickCards().length)preview(pickCards()[0].type);break;
    case 'spread':showSpread();break;
    case 'seat':if(s.phase!=='reclaim')showSeats();break;
    case 'number':showSeats(+d.num,true);break;
    case 'restart':if(modal==='seat')start(stagedSeats);break;
    case 'again':if(s.phase==='end'||!s.p[0].alive)start(s.n);break;
    case 'suggest':hint();break;
    case 'fiveMode':enterFive();break;
    case 'reclaim':openReclaim();break;
    case 'reclaimPick':if(modal==='reclaim'&&discardChoices().some(c=>c.id===+d.id)){reclaimId=+d.id;openReclaim(true);if(byKeys)putFocus(paper.querySelector('[data-act="reclaimConfirm"]'))}break;
    case 'reclaimConfirm':if(modal==='reclaim')submit('reclaim',{discardId:reclaimId});break;
    case 'clear':clearSelection();break;
    case 'rules':rules();break;
    case 'history':history();break;
    case 'finish':finish();break;
    case 'speed':setPace(nextPace(settings.speed));break;
    case 'speedChoose':if(modal==='menu')setPace(Number(d.speed));break;
    case 'sound':settings.sound=!settings.sound;storage.write('sound',settings.sound);controls();if(!settings.sound)mixer.silence();else{unlock();sound('tap')}notice(settings.sound?'已开启音效':'已关闭音效');break;
    case 'close':dismiss();break;
  }
}
let gestureOrigin=null;
function planDrag(id,before){
  const reject=instruction=>({ok:false,instruction});
  if(!myTurn()||choosing||sheet.open||locked())return reject('当前不能滑出手牌');
  if(fiveMode&&!before.includes(id))return reject('先点选要出的五种牌');
  const ids=before.includes(id)?before:[id];
  if(ids.some(stillTurning))return reject('等翻牌完成后再出');
  const cards=ids.map(id=>s.p[0].h.find(c=>c.id===id));
  if(cards.some(c=>!c))return reject('这张牌已经不在手上');
  if(fiveMode&&cards.length!==5)return reject('需要点选五种不同的牌');
  const key=classify(cards);
  if(!key)return reject(cards[0].type==='nope'?'否决只能在响应时用':cards[0].type==='defuse'?'摸到炸弹时自动泻火':'先点选同名牌或百搭猫组成组合');
  if(!canUse(key))return reject(needsTarget(key)?'这张牌没有可选目标':'当前没有可拿回的弃牌');
  return {ok:true,ids,key,target:needsTarget(key),instruction:'拖到桌面放下 · '+name(key),
    release:needsTarget(key)?'松手后选择目标':'松手打出 · '+name(key)};
}
const dragBlocked=()=>!g||!!intro||sheet.open||paused||document.hidden||locked();
gesture=globalThis.MiaoGesture&&hand.ownerDocument?.defaultView ? MiaoGesture.bind(hand,{
  stage:$('stage'), blocked:dragBlocked,
  canDrag:()=>myTurn()&&!choosing,
  canSweep:()=>!fiveMode&&!choosing&&myTurn(),
  overflow:()=>$('scrollHand').classList.contains('overflowing'),
  stamp:()=>({game:g,serial:s?.serial}),cards:sorted,selection:()=>selected,
  select:setPicked,sweep:MiaoHand.sweep,stillTurning,preview:handDetail,reduced:()=>reduced.matches,
  plan:planDrag,
  commit:(_plan,id,rect)=>{
    const plan=planDrag(id,selected);
    if(!plan.ok||plan.key!==_plan.key||plan.ids.length!==_plan.ids.length||
       plan.ids.some((id,i)=>id!==_plan.ids[i]))return false;
    const result=setPicked(plan.ids);
    if(result!==null&&result!=='no_change')return false;
    byKeys=false;
    if(plan.target){beginTarget();return choosing}
    gestureOrigin={id,rect};
    try{return submit('play')===null}finally{gestureOrigin=null}
  }
}) : MiaoHand.bind(hand,{
  blocked:()=>!g||!!intro||sheet.open||paused||now()<lock,
  canSelect:()=>!fiveMode&&!choosing&&(myTurn()||s.phase==='favor'&&g.humanAction()),
  overflow:()=>$('scrollHand').classList.contains('overflowing'),
  oneOnly:()=>s.phase==='favor',cards:sorted,selection:()=>selected,
  select:setPicked,stillTurning,preview:handDetail
});
hand.addEventListener('pointerdown',ev=>{if(ev.isTrusted&&ev.isPrimary)unlock()},{passive:true});
// A key/assistive click cannot consume the active finger's transaction.
// A canceled finger retains only an obsolete receipt until its click or
// the next real pointerdown. A fresh press on a new prompt always wins.
function discardPress(){
  heldPress=false;if(press)press={id:press.id,blocked:true};
}
document.addEventListener('pointerdown',ev=>{
  byKeys=false;
  if(ev.isPrimary===false){discardPress();return}
  const el=ev.target?.closest?.('[data-act]');
  heldPress=true;
  press={id:ev.pointerId,el,blocked:!!el?.disabled||el?.dataset?.act==='pick'&&stillTurning(+el.dataset.id),serial:s?.serial,game:g,epoch:viewChange};
},true);
document.addEventListener('pointerup',ev=>{if(press?.id===ev.pointerId)heldPress=false},true);
document.addEventListener('pointercancel',discardPress,true);
window.addEventListener('blur',discardPress);
document.addEventListener('click',ev=>{
  if(paused||document.hidden)return;
  if(ev.detail>0&&press){
    const began=press;
    if(ev.pointerId!=null&&ev.pointerId>=0&&ev.pointerId!==began.id)return;
    press=null;heldPress=false;
    const skip=!!intro&&began.el?.dataset?.act==='skipOpening';
    if(began.blocked||began.game!==g||began.serial!==s?.serial||!skip&&began.epoch!==viewChange||
       began.el!==ev.target.closest('[data-act]'))return;
  }else if(!ev.detail&&press)press.blocked=true;
  if(ev.target===sheet){const r=rect(paper);if(ev.clientX<r.left||ev.clientY<r.top||ev.clientX>r.right||ev.clientY>r.bottom)dismiss();return}
  const el=ev.target.closest('[data-act]');if(el){byKeys=ev.detail===0;act(el)}
});
paper.addEventListener('input',ev=>{if(ev.target.id==='depth')showDepth(+ev.target.value)});
sheet.addEventListener('cancel',e=>{e.preventDefault();dismiss()});
document.addEventListener('keydown',e=>{
  byKeys=true;
  if(e.key==='Enter'||e.key===' '){
    const button=e.target?.closest?.('[data-act]');
    if(button&&(e.repeat||button.dataset.act==='pick'&&stillTurning(+button.dataset.id))){e.preventDefault();return}
  }
  if(sheet.open||!s)return;
  if(e.key==='Escape'&&choosing){cancelTarget();return}
  if(e.key==='Escape'&&(selected.length||fiveMode))clearSelection();
});
document.addEventListener('visibilitychange',()=>document.hidden?suspend():resume());
window.addEventListener('pagehide',suspend);
window.addEventListener('pageshow',resume);
const saved=storage.read('seats',4),restored=readSession();
if(restored)start(restored.s.n,restored);
else lobby(Number.isInteger(saved)&&saved>=2&&saved<=8?saved:4);
$('targetTrack').addEventListener('scroll',updateArrow,{passive:true});
// A rotation moves just the target rail. No new deal, no controller reset,
// no detached duplicate targets. Settle old screen-space flights, preserving
// the selected cards, current actor, open dialog and pending response.
let previousSize=null;
function showTurnHint(){
  const hint=$('rotateTip'),caption=$('venueTitle');
  if(!hint||!caption)return;
  const show=presentation==='play'&&Number.isFinite(window.innerWidth)&&window.innerWidth>365&&window.innerWidth<=540&&!wideView()&&!skipTip;
  hint.hidden=!show;caption.hidden=show;
}
function dismissTurnHint(){
  skipTip=true;storage.write('rotateTip',true);showTurnHint();
}
function fitTable(){
  const wide=wideView(),w=window.innerWidth,h=window.innerHeight;
  const rotated=!!previousSize&&previousSize.wide!==wide;
  const changed=!!previousSize&&(rotated||Math.abs(previousSize.w-w)>3||Math.abs(previousSize.h-h)>60);
  if(changed){
    discardPress();gesture?.abort();fx.clear();mixer.silence();
    if(wide&&rotated&&!skipTip)dismissTurnHint();
  }
  previousSize={wide,w,h};
  const rail=$('targetRail'),into=$(wide?'mytable':'arena');
  if(into?.insertBefore&&rail.parentElement!==into){
    const focused=byKeys&&rail.contains(document.activeElement)?document.activeElement:null;
    into.insertBefore(rail,$(wide?'commands':'stage'));
    if(focused)putFocus(focused);
  }
  showTurnHint();resizeHand();measureTargets();
  if(choosing&&aim!==null){
    const active=[...$('targetTrack').querySelectorAll('button')].find(el=>Number(el.dataset.index)===aim);
    if(active){
      const a=rect(active),b=rect($('targetTrack'));
      if(a.left<b.left)$('targetTrack').scrollLeft+=a.left-b.left;
      if(a.right>b.right)$('targetTrack').scrollLeft+=a.right-b.right;
      updateArrow();
    }
  }
  const scroll=$('scrollHand');
  if(changed&&selected.length){
    const active=hand.querySelector('[data-id="'+selected.at(-1)+'"]');
    if(active){
      if(active.offsetLeft<scroll.scrollLeft)scroll.scrollLeft=Math.max(0,active.offsetLeft-9);
      else if(active.offsetLeft+active.offsetWidth>scroll.scrollLeft+scroll.clientWidth)
        scroll.scrollLeft=active.offsetLeft+active.offsetWidth-scroll.clientWidth+10;
    }
  }
  reflectScroll();
  if(s&&(rotated||choosing))status();
  if(myTurn()&&!selected.length&&!s.p[0].known.length&&!sheet.open&&!choosing){
    const text=suggestText([]);
    if($('hintline').innerHTML!==text)$('hintline').innerHTML=text;
  }
}
function reflectScroll(){
  const scroll=$('scrollHand'),left=scroll.scrollLeft;
  // A flight uses screen coordinates. If the player moves its destination
  // midair, settle into the actual slot rather than a detached old one.
  if(Number.isFinite(incoming?.left)&&Math.abs(left-incoming.left)>4)fx.clear('draw-reveal');
  scroll.classList.toggle('edge-left',left>3);
  scroll.classList.toggle('edge-right',scroll.scrollWidth-scroll.clientWidth-left>3);
}
$('scrollHand').addEventListener('scroll',reflectScroll,{passive:true});
window.addEventListener('resize',fitTable,{passive:true});
if(typeof ResizeObserver!=='undefined')new ResizeObserver(fitTable).observe($('scrollHand'));
fitTable();
// This is an allowlist, not a copy of game state with a few keys removed.
// Slots are positions on the current screen, never physical card IDs. Fresh
// observations cannot identify the seed, a hand beyond our own or the deck.
function playerView(){
  if(!g||intro){
    const board={players:intro?s.n:stagedSeats,turn:intro?1:0,phase:intro?'dealing':'setup',dialog:null,
      blocked:intro?'dealing':document.hidden?'hidden':'setup',actorSeat:null,humanSeat:1,alive:true,
      hand:intro?sorted().slice(0,intro.counts[0]).map((c,i)=>({slot:'h'+(i+1),name:name(c.type),effect:C[c.type].note,selected:false})):[],
      opponents:intro?s.p.slice(1).map((p,i)=>({seat:i+2,name:p.name,alive:true,count:intro.counts[i+1]})):[],
      remaining:intro?intro.total-intro.sent:null,message:intro?'正在按座位发牌':'选人数后开始发牌',
      recent:[],lastPlay:null,selected:[],selection:null,targets:[],actions:!g&&!document.hidden&&!heldPress?['miao_restart']:[],panels:[]};
    return {round:roundNumber,change:viewChange+':'+presentation,board};
  }
  const mine=s.p[0],human=g.humanAction(),k=picked(),q=s.pending,faces=s.face;
  const cards=sorted().map((c,i)=>incoming?.id===c.id?
    {slot:'h'+(i+1),name:'翻牌中',effect:'新牌抵达手牌位后显示。',selected:false}:
    {slot:'h'+(i+1),name:name(c.type),effect:C[c.type].note,selected:selected.includes(c.id)});
  const blocked=document.hidden||paused?'hidden':heldPress?'pointer':locked()?'cooldown':
    !sheet.open&&!human&&s.phase!=='end'?'computer':null;
  const actions=[],panels=[];
  const canTouch=blocked!=='hidden'&&blocked!=='pointer';
  const ready=canTouch&&!locked(),onTable=!sheet.open;
  if(canTouch){
    if(sheet.open)panels.push('close');
    else if(ready){
      if(cards.length)panels.push('detail');
      if(choosing)panels.push('cancelTarget');
      if(myTurn()&&!choosing&&!selected.length&&mine.known.length)panels.push('memory');
      if(human&&s.phase==='alter')panels.push('order');
      if(human&&s.phase==='defuse')panels.push('placement');
      if(human&&s.phase==='reclaim')panels.push('reclaim');
    }
    if(panels.length)actions.push('miao_panel');
    if(ready&&s.phase!=='reclaim'&&(onTable||['finish','eliminated','seat','menu'].includes(modal)))actions.push('miao_restart');
  }
  if(ready&&human){
    if((onTable||modal==='spread')&&!choosing&&['turn','favor'].includes(s.phase)&&cards.length)actions.push('miao_select');
    if(onTable&&s.phase==='turn'){
      if(canUse(k))actions.push('miao_play');
      if(!choosing)actions.push('miao_draw');
    }
    if(onTable&&s.phase==='reaction')actions.push('miao_react');
    if(s.phase==='reclaim'&&(onTable||modal==='reclaim'))actions.push('miao_take_discard');
    if(onTable&&s.phase==='favor'&&selected.length===1)actions.push('miao_give');
    if(modal==='order'&&s.phase==='alter')actions.push('miao_reorder');
    if((onTable||modal==='place')&&s.phase==='defuse')actions.push('miao_hide');
  }
  const canAim=myTurn()&&needsTarget(k);
  const board={
    players:s.n,turn:s.turn,phase:s.phase,dialog:modal||null,blocked,
    actorSeat:s.phase==='end'?null:current()+1,
    humanSeat:1,alive:mine.alive,hand:cards,
    opponents:s.p.slice(1).map((p,i)=>({seat:i+2,name:p.name,alive:p.alive,count:p.alive?p.h.length:0})),
    remaining:s.deck.length,bombs:Math.max(0,g.alive()-1-(s.phase==='defuse'?1:0)),
    // The same visible lines shown in 牌谱. Never spread an event: its raw
    // object also has fields for replay, future actions and visual effects.
    message:lineFor(s.event),recent:s.log.slice(0,5).map(visibleRow),
    lastPlay:faces?{seat:faces.who+1,cards:faces.faces.map(name),message:faces.text}:null,
    selected:cards.filter(c=>c.selected).map(c=>c.slot),
    selection:k?{name:name(k),effect:(combos[k]||C[k]).hint,requiresTarget:canAim,requiresName:k==='triple'}:null,
    targets:canAim?g.targets(k).map(i=>i+1):[],choosingTarget:choosing,
    targetSeat:aim===null?null:aim+1,requestName:ask?name(ask):null,
    actions,panels
  };
  if(s.fiveEnabled&&myTurn())board.fiveAvailable=canBuildFive();
  if(s.attacked&&s.phase==='turn')board.due=s.due;
  if(myTurn()&&!selected.length&&mine.known.length)board.knownCount=mine.known.length;
  if(canAim&&k==='triple')board.requestNames=keys.slice(1).map(name);
  if(human&&s.phase==='reaction')board.reaction={
    sourceSeat:q.source+1,name:q.title,targetSeat:q.target===null?null:q.target+1,negated:q.negated,effect:actionEffect(s,q)
  };
  if(human&&s.phase==='favor')board.giveTo=q.source+1;
  if(human&&s.phase==='reclaim'){
    board.discards=discardChoices().map((c,i)=>({slot:'d'+(i+1),name:name(c.type),count:c.count,effect:C[c.type].note}));
  }
  if(human&&s.phase==='defuse'){
    board.placement={min:1,max:s.deck.length+1};
    if(modal==='place')board.placement.current=depth+1;
  }
  if(modal==='preview'&&C[detailType])board.detail={name:name(detailType),effect:C[detailType].note};
  if(modal==='memory'||modal==='order'&&human&&s.phase==='alter'){
    const visible=modal==='order'?q.top:mine.known;
    board.reveal=visible.map((c,i)=>({slot:'p'+(i+1),name:name(c.type),effect:C[c.type].note}));
    if(modal==='order')board.stagedOrder=reorder.map(id=>'p'+(visible.findIndex(c=>c.id===id)+1));
  }
  if(s.phase==='end')board.result={winnerSeat:s.winner+1,rank:s.winner===0?1:s.n-s.dead.indexOf(0)};
  // Flip progress invalidates a tool observation, not an in-flight human press.
  return {round:roundNumber,change:viewChange+':'+(incoming?'back':'face'),board};
}
function playerMove(action,input,visible){
  const own=i=>sorted()[Number(i.slice(1))-1];
  switch(action){
    case 'miao_select':return setPicked(input.cards.map(i=>own(i)?.id));
    case 'miao_play':{
      if(visible.selection.requiresName!==('requestName'in input)||
          visible.selection.requiresTarget!==('targetSeat'in input))return 'invalid';
      const wanted=input.requestName?keys.slice(1).find(t=>name(t)===input.requestName):null;
      if(input.requestName&&!wanted)return 'invalid';
      return submit('play',{target:input.targetSeat?input.targetSeat-1:null,wanted});
    }
    case 'miao_take_discard':{
      const c=discardChoices()[Number(input.slot.slice(1))-1];
      return c?submit('reclaim',{discardId:c.id}):'invalid';
    }
    case 'miao_draw':return submit('draw');
    case 'miao_react':return submit('react',{stop:input.response==='stop'});
    case 'miao_give':return submit('give');
    case 'miao_reorder':return submit('reorder',{order:input.order.map(i=>s.pending.top[Number(i.slice(1))-1]?.id)});
    case 'miao_hide':return submit('hide',{at:input.position-1});
    case 'miao_panel':{
      const op=input.mode;
      if((op==='detail')!==('slot'in input))return 'invalid';
      if(!visible.panels.includes(op))return 'unavailable';
      if(op==='detail')return handDetail(own(input.slot)?.id);
      else if(op==='close')dismiss();
      else if(op==='cancelTarget')cancelTarget();
      else if(op==='placement')place(Math.floor(s.deck.length/2));
      else if(op==='order')order();
      else if(op==='memory')memory();
      else if(op==='reclaim')openReclaim();
      return null;
    }
    case 'miao_restart':
      if(input.confirm!==true||!Number.isInteger(input.players)||input.players<2||input.players>8)return 'invalid';
      start(input.players);return null;
    default:return 'invalid';
  }
}
if(globalThis.MiaoExperience){
  MiaoExperience.mount({doc:document,host:window,view:playerView,dispatch:playerMove});
}
})();
