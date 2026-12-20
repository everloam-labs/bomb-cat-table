/* 喵局 · 炸弹夜市  |  Solo table with optional AI and online rooms. */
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
const artUrl=art=>'art/'+art+'.svg'+((art>=20&&art<=23||/^(2[0-3])$/.test(String(art)))?'?v=2':'');
const img=(art,alt='',face=false)=>{
  const source=essentialArt[art]||missingArt.get(String(art))||artUrl(art);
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
    for(let id=0;id<=23;id++){
      if(id>=17&&id<=19)continue;
      const eager=new Image();
      if('fetchPriority' in eager)eager.fetchPriority='low';
      eager.decoding='async';
      warmArtRefs.push(eager);
      eager.src=artUrl(id);
    }
  }
  if(typeof window.requestIdleCallback==='function')window.requestIdleCallback(queue,{timeout:450});
  else setTimeout(queue,0);
}
function markFaceArt(el){
  if(el?.tagName!=='IMG'||!el.isConnected||!el.hasAttribute('data-face-art')||!el.complete||!el.naturalWidth)return;
  el.setAttribute('data-art-ready','');
}
const avatar=i=>img('avatar'+(s?.p?.[i]?.avatar??i));
const button=(act,text,cls='',extra='')=>'<button type="button" class="'+cls+'" data-act="'+act+'" '+extra+'>'+text+'</button>';
const cta=(act,text,cls='',disabled=false,id='')=>button(act,text,'cta '+cls,(disabled?'disabled ':'')+(id?'id="'+id+'"':''));
const roleIcon=t=>({bomb:'fuse',defuse:'shears',nope:'stop',skip:'skip',attack:'attack',target:'target',favor:'hand',shuffle:'mix',future:'eye',alter:'order',bottom:'draw',wild:'magic',reverse:'mix',swap_tb:'order',swap_hand:'cards',catomic:'fuse'})[t]||(cats.includes(t)?'cat_'+t:'paw');
// Error events do not bubble. Capture just game art and keep the image
// box, control name and author art on every working network path.
function artFailure(el){
  if(el?.tagName!=='IMG'||!el.isConnected)return;
  const src=el.getAttribute('src'),art=el.dataset.art||(src==='art/back.svg'?'back':'');
  if(!/^(?:back|avatar[0-7]|[0-9]|1[0-9]|2[0-3])$/.test(art)||src!==artUrl(art))return;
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
function cardKind(type){
  if(type==='bomb'||type==='defuse')return type;
  return type==='wild'||cats.includes(type)?'cat':'action';
}
function card(type,{id,act,chosen=false,label,cls='',disabled=false}={}){
  const c=C[type],tag=act?'button':'span';
  const attrib=act?'type="button" data-act="'+act+'" '+(id===undefined?'':'data-id="'+id+'" ')+(disabled?'disabled ':'')+(id===undefined?'':'aria-pressed="'+chosen+'" '):'role="img" ';
  return '<'+tag+' class="card '+cls+(chosen?' chosen':'')+'" '+attrib+'data-type="'+type+'" data-kind="'+cardKind(type)+'" data-length="'+c.name.length+'" aria-label="'+(label||c.name+'，'+c.hint)+'" style="--tone:'+c.color+'">'+cardFace(type,act==='pick',chosen)+'</'+tag+'>';
}
const storage={read:(k,d)=>{try{return JSON.parse(localStorage.getItem('miaoyu.3.'+k))??d}catch{return d}},write:(k,v)=>{try{localStorage.setItem('miaoyu.3.'+k,JSON.stringify(v))}catch{}}};
const PACE=Object.freeze([.5,1,2,4]);
const validPace=x=>PACE.includes(x);
const nextPace=x=>PACE[(PACE.indexOf(x)+1)%PACE.length];
const normalMotionPace=x=>x===.5?1:x;
const settings={speed:1,preference:storage.read('speedChoiceR11',0),sound:storage.read('sound',true)};
let g,s,selected=[],modal='',timer=0,generation=0,lock=0,noticeID=0,stagedSeats=4,aim=null,ask=null,reorder=[],depth=0,shownOut=false,finishOffered=false,spread=false;
let skipTip=storage.read('rotateTip',false),intro=null,presentation='setup',fiveMode=false,reclaimId=null;
let onlineClockOffset=0;
let reconnecting=false,onlineMode=false,onlineRoom=null,lastOnlineRoundId=null,lastOnlineSerial=0,reactionCountdown=0;
const onlineApi=globalThis.MiaoOnline||window.MiaoOnline;
// One speech balloon, independent of the board HTML rebuilt on every move.
const aiWaitMs=3800;
const aiModel=MiaoAI.models[0];
let aiMode=true,available=false,personas=[],chat=MiaoAI.createChat(),budget=MiaoAI.roundBudget;
let requestAI,speechTimer,speaker=0,onlineSpeech,aiRound,hasAITrace=false;
try{aiMode=localStorage.getItem('miao.aiMode')!=='rules'}catch{}
const aiEnabled=()=>aiMode&&available;
function paintAISwitches(){
  for(const id of ['soloAI','roomAI']){
    const el=$(id),hint=$(id+'Hint');
    const noBots=id==='roomAI'&&onlineRoom?.fillBots===false;
    el.disabled=!available||noBots;
    el.setAttribute('aria-checked',String(aiEnabled()&&!noBots));
    hint.hidden=available&&!noBots;
    hint.textContent=noBots?'未启用补位':'普通电脑';
  }
}
function toggleAI(){
  aiMode=!aiMode;
  try{localStorage.setItem('miao.aiMode',aiMode?'ai':'rules')}catch{}
  paintAISwitches();
}
function aiButton(){
  const enabled=aiEnabled();
  return button('toggleAI',icon('paw')+'AI 对话：'+(enabled?'开':'关'),'',
    'aria-pressed="'+enabled+'"'+(available?'':' disabled'));
}
function syncRoomAI(){
  if(onlineMode&&onlineRoom?.isHost&&onlineRoom.phase==='play'){
    onlineApi.send({type:'brain',model:aiEnabled()?aiModel:null});
  }
}
async function checkBrain(){
  if(typeof fetch!=='function')return;
  const ctrl=new AbortController(),limit=setTimeout(()=>ctrl.abort(),3000);
  try{
    const res=await fetch('/api/ai-status',{signal:ctrl.signal});
    if(!res.ok||(await res.json()).available!==true||ctrl.signal.aborted)return;
    available=true;
    paintAISwitches();
    if(modal==='menu')showMenu(true);
    if(!aiMode||presentation!=='play')return;
    if(onlineMode)syncRoomAI();
    else if(g&&!g.humanAction()&&!intro&&!sheet.open&&!paused)schedule();
  }catch{/* Offline play needs no AI service. */}
  finally{clearTimeout(limit)}
}
function placeSpeech(){
  if(!speaker)return;
  const el=$('catSpeech'),seat=rect($('seat'+speaker)),arena=rect($('arena'));
  if(!seat||!arena)return;
  const center=seat.left+seat.width/2,width=el.offsetWidth;
  const left=Math.max(arena.left+6,Math.min(center-width/2,arena.right-width-6));
  el.style.left=left-arena.left+'px';
  el.style.top=seat.bottom-arena.top+3+'px';
  el.style.setProperty('--tail',Math.max(10,Math.min(width-10,center-left))+'px');
}
function speak(i,text,thinking=false){
  const el=$('catSpeech');
  const line=thinking?'琢磨中…':MiaoAI.clean(text);
  // A new request or a silent answer must not replace or extend a spoken line.
  if(i&&speaker&&!el.classList.contains('waiting')&&(thinking||!line))return;
  clearTimeout(speechTimer);
  speaker=line?i:0;el.hidden=!speaker;
  if(!speaker)return;
  el.textContent=line;
  el.classList.toggle('waiting',thinking);
  placeSpeech();
  speechTimer=setTimeout(()=>speak(0),thinking?aiWaitMs:2600);
}
function clearThinking(){
  if($('catSpeech').classList.contains('waiting'))speak(0);
}
function cancelAI(){
  requestAI?.abort();requestAI=null;clearThinking();
}
function ponder(i,emote=''){
  if(!aiEnabled()||!budget||!i||onlineMode)return;
  const actions=MiaoAI.choices(g,i,emote?'emote_reply':s.phase);
  if(!actions.length)return;
  // A candidate responder is private until the engine actually plays their veto.
  const reaction=!emote&&s.phase==='reaction';
  requestAI?.abort();
  if(!reaction)speak(i,'',true);
  budget--;
  const ctrl=requestAI=new AbortController(),limit=setTimeout(()=>ctrl.abort(),reaction?1400:aiWaitMs);
  const aborted=new Promise(resolve=>ctrl.signal.addEventListener('abort',()=>resolve(null),{once:true}));
  const data={roundId:aiRound,model:aiModel,...MiaoAI.payload(g,i,personas[i],actions,emote,chat.recentQuips[i],chat.tableChat)};
  const request=fetch('/api/ai-decide',{method:'POST',signal:ctrl.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
    .then(res=>res.ok?res.json():null).catch(()=>null);
  return Promise.race([request,aborted]).then(result=>{
    clearTimeout(limit);
    if(ctrl!==requestAI)return null;
    requestAI=null;
    if(result?.reason==='round_budget')budget=0;
    const index=result?.actionIndex;
    if(ctrl.signal.aborted||!Number.isInteger(index)||!actions[index]){
      if(!reaction)clearThinking();
      return null;
    }
    if(!hasAITrace){
      hasAITrace=true;
      try{sessionStorage.setItem(memoryKey+'.trace',aiRound)}catch{}
    }
    if(!reaction)speak(i,chat.say(i,s.p[i].name,actions[index].key,result.quip,now()));
    const vetoQuip=reaction&&actions[index].args[1]===true?result.quip:null;
    return {index,seat:i,vetoQuip};
  });
}
function setLobbyMode(mode){
  const online=mode==='online';
  $('tabSolo')?.setAttribute('aria-selected',String(!online));
  $('tabOnline')?.setAttribute('aria-selected',String(online));
  if($('soloPanel'))$('soloPanel').hidden=online;
  if($('onlinePanel'))$('onlinePanel').hidden=!online;
  if(online){
    const savedNick=storage.read('nick','');
    if($('nickInput')&&!$('nickInput').value&&savedNick)$('nickInput').value=savedNick;
  }
}
function setOnlineStatus(text){if($('onlineStatus'))$('onlineStatus').textContent=text}
function copyInviteLink(){
  const url=onlineApi?.inviteUrl?.();if(!url)return;
  if(navigator.clipboard?.writeText){
    navigator.clipboard.writeText(url).then(()=>notice('已复制邀请链接 · 发给朋友点开直接进房'),()=>notice('房间链接：'+url));
  }else notice('房间链接：'+url);
}
function renderOnlineLounge(room){
  onlineRoom=room;
  stagePresentation('setup');setLobbyMode('online');
  if($('onlineEntry'))$('onlineEntry').hidden=true;
  if($('onlineLounge'))$('onlineLounge').hidden=false;
  if($('roomCodeText'))$('roomCodeText').textContent=room.code;
  const rosterEl=$('roomRoster');
  if(rosterEl){
    const chips=room.roster.map(p=>'<span class="rosterChip'+(p.isMe?' selfChip':'')+(p.connected?'':' offChip')+'">'+img('avatar'+p.avatar)+'<em>'+escapeText(p.name)+(p.isHost?' · 房主':'')+(p.connected?'':'（离线）')+'</em></span>');
    const empties=Math.max(0,(room.fillBots?room.maxSeats:Math.max(2,room.roster.length))-room.roster.length);
    for(let i=0;i<empties;i++)chips.push('<span class="rosterChip emptyChip"><em>'+(room.fillBots?'电脑补位':'等待好友…')+'</em></span>');
    rosterEl.innerHTML=chips.join('');
    paintLobbyMics();
  }
  const hostBox=$('roomHostOpts');
  if(hostBox){
    hostBox.hidden=!room.isHost;
    paintAISwitches();
    if(room.isHost){
      const row=$('roomSeatsRow');
      if(row)row.innerHTML=Array.from({length:7},(_,i)=>{
        const n=i+2,dis=n<room.roster.length;
        return button('roomSeats',n+' 人','','data-num="'+n+'" aria-pressed="'+(room.maxSeats===n)+'"'+(dis?' disabled':''));
      }).join('');
      if($('fillBotsChk'))$('fillBotsChk').checked=!!room.fillBots;
    }
  }
  const startBtn=$('startRoomBtn');
  if(startBtn){
    const ready=room.fillBots?Math.max(room.maxSeats,room.roster.length)>=2:room.roster.length>=2;
    startBtn.disabled=!room.isHost||!ready;
    startBtn.textContent=room.isHost?(ready?'开始好友局（'+(room.fillBots?Math.max(room.maxSeats,room.roster.length):room.roster.length)+'人）':'至少需要 2 人'):'等待房主开始…';
  }
}
function makeOnlineProxy(state){
  return {
    s:state,
    alive:()=>state.p.reduce((m,p)=>m+Number(p.alive),0),
    targets:key=>state.p.map((p,i)=>p.alive&&i!==state.actor&&(key==='target'||key==='swap_hand'||p.h.length)?i:-1).filter(i=>i>=0),
    reclaimOptions:()=>{
      if(!state.fiveEnabled||!['turn','reclaim'].includes(state.phase))return [];
      const paid=state.phase==='reclaim'?(state.pending?.paid||[]):[];
      return state.discard.filter(c=>c.type!=='bomb'&&!paid.includes(c.id));
    },
    responder:()=>state.phase==='reaction'&&state.canReact?0:undefined,
    humanAction:()=>{
      if(state.phase==='end')return false;
      if(state.phase==='reaction')return !!state.canReact;
      if(state.phase==='favor')return state.pending?.target===0;
      return state.actor===0;
    }
  };
}
function stopReactionCountdown(){clearTimeout(reactionCountdown);reactionCountdown=0}
function reactionTime(){
  return onlineMode&&s?.phase==='reaction'&&s.reactionEndsAt>0?Math.max(0,s.reactionEndsAt-(Date.now()+onlineClockOffset)):0;
}
function seconds(ms){return ms>0?' · '+Math.ceil(ms/1000)+'s':''}
function syncReactionCountdown(){
  stopReactionCountdown();
  if(!onlineMode||s?.phase!=='reaction'||paused||document.hidden)return;
  const left=reactionTime();
  if(s.canReact){
    const btn=$('commands')?.querySelector?.('[data-act="nope"]');
    if(btn)btn.textContent=(s.pending?.negated?'反':'')+name('nope')+seconds(left);
  }else status();
  // Align to the next displayed second, recalculating from the server deadline.
  if(left>0)reactionCountdown=setTimeout(syncReactionCountdown,left%1000||1000);
}
function resetOnlineRound(){
  clearStolenGhost();
  reconnecting=false;resetParty();
  lastOnlineRoundId=null;lastOnlineSerial=0;
  stopReactionCountdown();cancelTimer();protect(0);clearTimeout(noticeID);
  $('notice').classList.remove('on');
  discardPress();gesture?.abort(false);removeTarget();closeSheet();
  selected=[];spread=false;fiveMode=false;reclaimId=null;shownOut=false;finishOffered=false;shownChoice=-1;
  centerKey='';stackKey=null;seatBubbles.clear();seatAnim.clear();hoverHandIdx=-1;
  liveDragOrigin=null;incoming=null;reorder=[];depth=0;
  fx.clear();mixer.silence();
}
function updateRoomUrl(code){
  const params=new URLSearchParams(location.search);
  if(code)params.set('room',code);else params.delete('room');
  const search=params.toString();
  window.history.replaceState(null,'',location.pathname+(search?'?'+search:'')+location.hash);
}
function handleOnlineRoom(msg){
  const restoredSocket=reconnecting;
  if(restoredSocket){reconnecting=false;resetParty()}
  const entering=!onlineMode||onlineRoom?.code!==msg.code||presentation!=='play'||
    lastOnlineRoundId!==msg.state?.roundId||(s?.phase==='end'&&msg.state?.phase!=='end');
  onlineRoom=msg;onlineMode=true;
  rtc?.sync(msg.voicePeers||[],msg.mySeat,msg.seatRevision);
  if(restoredSocket&&call.joined)rtc?.reannounce();
  // A local exit during the outage could not reach the server.
  else if(!call.joined&&!call.joining&&msg.voicePeers?.some(p=>p.seat===msg.mySeat)){
    onlineApi.send({type:'rtc_state',joined:false});
  }
  if(new URLSearchParams(location.search).get('room')!==msg.code)updateRoomUrl(msg.code);
  if(msg.phase==='lobby'||!msg.state){
    resetOnlineRound();g=null;s=null;
    renderOnlineLounge(msg);
    return;
  }
  const prevHand=s?.p?.[0]?.h||[];
  const prevHandIds=new Set(prevHand.map(c=>c.id));
  const prevPending=s?.pending||null;
  if(entering){
    resetOnlineRound();lastOnlineRoundId=msg.state.roundId;roundNumber++;
  }
  onlineClockOffset=Number.isFinite(msg.state.serverNow)?msg.state.serverNow-Date.now():0;
  g=makeOnlineProxy(msg.state);s=g.s;
  if(entering){stagePresentation('play');controls();$('scrollHand').scrollLeft=0}
  const changed=s.serial>lastOnlineSerial;
  const liveChange=changed&&!entering&&!restoredSocket;
  const fresh=liveChange?s.p[0].h.find(c=>!prevHandIds.has(c.id))?.id:null;
  let loss,from=[];
  if(changed){
    if(liveChange){
      loss=recordSeatReaction(s.event,prevPending);
      if(s.event.mode==='play'&&s.event.who===0){
        // The server preserves play order, which can differ from hand order.
        const removed=prevHand.filter(old=>!s.p[0].h.some(c=>c.id===old.id));
        from=handOrigins(s.event.faces.map(type=>{
          const i=removed.findIndex(c=>c.type===type);
          return i<0?null:removed.splice(i,1)[0].id;
        }));
      }
    }
    lastOnlineSerial=s.serial;
    // Prune selected cards no longer in hand
    selected=selected.filter(id=>s.p[0].h.some(c=>c.id===id));
    if(choosing&&(!myTurn()||!selected.length))removeTarget();
    if(sheet.open&&['order','place','reclaim'].includes(modal)){
      if(!(modal==='order'&&s.phase==='alter'&&s.actor===0)&&
         !(modal==='place'&&s.phase==='defuse'&&s.actor===0)&&
         !(modal==='reclaim'&&s.phase==='reclaim'&&s.actor===0))closeSheet();
    }
  }
  render(fresh);
  if(s.speech&&onlineSpeech!==s.speech.id&&!paused&&!sheet.open){
    onlineSpeech=s.speech.id;speak(s.speech.seat,s.speech.text,s.speech.thinking);
  }else if(!s.speech&&speaker)speak(0);
  if(modal==='menu')showMenu(true);
  if(liveChange)effects(s.event,prevPending,from,fresh,loss);
  syncReactionCountdown();
  if(s.phase==='end'){
    if(!finishOffered&&(changed||!timer))after(750,finish);
  }else if(!s.p[0].alive&&!shownOut){
    if(!timer)after(780,eliminated);
  }else if(s.phase==='alter'&&s.actor===0&&shownChoice!==s.serial)order();
  else if(s.phase==='reclaim'&&s.actor===0&&shownChoice!==s.serial)openReclaim();
  else if(liveChange&&s.event?.mode==='peek'&&s.event?.who===0)memory();
}
function joinOnlineRoom(code){
  if(!onlineApi){notice('联机模块未加载');return}
  const clean=String(code||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6);
  if(clean.length<3){notice('请输入有效的房间号');return}
  const nick=($('nickInput')?.value||'').trim()||storage.read('nick','')||'玩家';
  storage.write('nick',nick);
  setOnlineStatus('正在连接房间 '+clean+'…');
  onlineApi.connect({
    code:clean,name:nick,
    onRoom:handleOnlineRoom,onEmote:showFace,
    onPeers:peers=>rtc?.sync(peers),onSignal:data=>rtc?.signal(data),
    onReset:()=>{reconnecting=true;rtc?.leave();notice('房间已在其他页面打开')},
    onError:err=>{
      if(reconnecting&&(call.joined||call.joining))rtc?.leave();
      notice(err);setOnlineStatus(err);
    },
    onStatus:st=>{
      if(st==='reconnecting'){
        reconnecting=true;clearStolenGhost();resetParty();
        notice('网络波动，正在自动重连房间…');
      }
      else if(st==='offline'){rtc?.leave();setOnlineStatus('连接已断开，请重新加入')}
    }
  });
}
async function createOnlineRoom(){
  if(!onlineApi){notice('联机模块未加载');return}
  const nick=($('nickInput')?.value||'').trim()||storage.read('nick','')||'房主';
  storage.write('nick',nick);
  setOnlineStatus('正在创建房间…');
  const res=await onlineApi.createRoom();
  if(res.cancelled)return;
  if(!res.ok){notice(res.error);setOnlineStatus(res.error);return}
  joinOnlineRoom(res.code);
}
function leaveOnlineRoom(){
  // Closing a dialog navigates back to the underlying room URL asynchronously.
  if((sheet.open||choosing)&&window.history?.state?.miaoDialog2){
    window.addEventListener('popstate',()=>{if(!onlineMode)updateRoomUrl(null)},{once:true});
  }
  rtc?.leave();
  onlineApi?.disconnect?.({explicit:true});
  resetOnlineRound();
  onlineMode=false;onlineRoom=null;g=null;s=null;
  if(rtc)paintVoice();
  if($('onlineEntry'))$('onlineEntry').hidden=false;
  if($('onlineLounge'))$('onlineLounge').hidden=true;
  setOnlineStatus('发链接给朋友免登录直接入座，空位可由电脑补齐。');
  if(globalThis.location?.search&&new URLSearchParams(location.search).has('room'))updateRoomUrl(null);
  lobby(stagedSeats);
  setLobbyMode('online');
}
function stagePresentation(stage){
  closeInspector();
  resetParty();
  presentation=stage;$('venue').dataset.presentation=stage;$('lobby').hidden=stage!=='setup';
  for(const id of ['seats','menu','spread','ticker'])$(id).disabled=stage!=='play';
  $('pace').hidden=stage!=='play';
}
function lobby(n,refocus=false){
  clearStolenGhost();
  stagedSeats=n;stagePresentation('setup');viewChange++;
  $('lobbySeats').innerHTML=Array.from({length:7},(_,i)=>button('lobbySeat',i+2+' 人','','data-num="'+(i+2)+'" aria-pressed="'+(n===i+2)+'"')).join('');
  const roster=$('lobbyRoster');
  if(roster){
    const seatsNames=['你','团子','乌龙','麻薯','泡芙','阿橘','墨墨','青豆'];
    roster.innerHTML=Array.from({length:n},(_,i)=>'<span class="rosterChip'+(i===0?' selfChip':'')+'">'+avatar(i)+'<em>'+seatsNames[i]+'</em></span>').join('');
  }
  $('lobbyCaption').textContent='每席 '+STARTING+' 张 · 炸弹 '+(n-1)+' 张\n上滑甩牌或点牌即出';
  $('lobbyStart').textContent='开始 '+n+' 人局';
  $('lobbyStart').disabled=false;
  if(refocus&&byKeys)putFocus($('lobbySeats').querySelector('[data-num="'+n+'"]'));
}
const wideView=()=>window.innerWidth>window.innerHeight&&window.innerHeight<=539;
let roundNumber=0,viewChange=0,detailType=null,heldPress=false;
// A normal draw commits at once but remains face down until it lands.
// This is visual state only: it never delays a fresh legal decision.
let incoming=null;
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
let choosing=false,gesture,shownChoice=-1,paused=!!document.hidden,centerKey='',stackKey='';
const seatBubbles=new Map(),seatAnim=new Map();
let hoverHandIdx=-1;
const fx=MiaoMotion.create({host:document,layer:$('motions'),reduced,card,back:img('back')});
const mixer=MiaoFoley.create({host:window,enabled:()=>settings.sound&&!paused});
const voice=globalThis.MiaoVoice?.create();
// Keep BGM's saved slider value separate from its temporary playback gain.
function roomMusic(){
  if(!globalThis.MiaoBgm)return;
  let ducked=false,temporary=false;
  const music=MiaoBgm.create({document,AudioContext:window.AudioContext,webkitAudioContext:window.webkitAudioContext,
    localStorage:{getItem:key=>localStorage.getItem(key),setItem:(key,value)=>{
      if(!temporary)localStorage.setItem(key,value);
    }}});
  let volume=music.volume;
  function apply(){
    temporary=true;
    try{music.setVolume(volume*(ducked ? .5 : 1))}finally{temporary=false}
  }
  return {...music,get volume(){return volume},get enabled(){return music.enabled},
    duck(value){if(ducked!==value){ducked=value;apply()}},
    setVolume(value){
      music.setVolume(value);volume=music.volume;
      if(ducked)apply();
    }};
}
const bgm=roomMusic();
let call={peers:[],silenced:new Set()},speakers=new Set();
const rtc=globalThis.MiaoRtc?.create({
  // Capture may finish during a socket outage. The restored snapshot reannounces it.
  send:msg=>(reconnecting&&msg.type==='rtc_state'&&msg.joined)||onlineApi.send(msg),onNotice:notice,
  onSpeaking:active=>{speakers=active;paintSpeakers()},
  onState:state=>{call=state;bgm?.duck(state.joined);paintVoice()}
});
function micMenu(show){
  $('micMenu').hidden=!show;
  $('micBtn').setAttribute('aria-expanded',String(show));
}
function paintSpeakers(){
  if(!onlineRoom?.roster)return;
  const me=onlineRoom.mySeat;
  $('micBtn').classList.toggle('speaking',speakers.has(me)&&!call.muted);
  $('self').classList.toggle('speaking',speakers.has(me)&&!call.muted);
  for(let i=1;i<onlineRoom.roster.length;i++){
    const seat=(me+i)%onlineRoom.roster.length;
    $('seat'+i)?.classList.toggle('speaking',speakers.has(seat));
  }
}
function paintLobbyMics(){
  if(onlineRoom?.phase!=='lobby')return;
  const chips=$('roomRoster').children;
  for(const {seat} of onlineRoom.roster){
    const chip=chips?.[seat],peer=call.peers.find(p=>p.seat===seat);
    if(!chip)continue;
    if(peer)chip.dataset.mic=peer.muted?'闭麦':'在麦';
    else delete chip.dataset.mic;
  }
}
let menuContent='';
function paintVoice(){
  const mic=$('micBtn'),room=onlineRoom;
  mic.hidden=!onlineMode||room.phase!=='play';
  if(mic.hidden||!call.joined)micMenu(false);
  mic.disabled=$('roomMic').disabled=call.joining||reconnecting;
  mic.classList.toggle('joined',call.joined);
  mic.classList.toggle('muted',call.muted);
  mic.setAttribute('aria-label',call.joined?(call.muted?'已闭麦，语音设置':'已开麦，语音设置'):'加入语音');
  $('roomMic').textContent=call.joining?'正在连接…':!call.joined?'加入语音':call.muted?'已闭麦 · 开麦':'已开麦 · 闭麦';
  $('roomMicExit').hidden=!call.joined;
  if(!room?.roster)return;
  const rows=call.peers.filter(p=>p.seat!==room.mySeat).map(({seat})=>
    button('peerMute',escapeText(room.roster[seat]?.name||'好友')+' · '+(call.silenced.has(seat)?'取消静音':'静音'),'','data-seat="'+seat+'"'));
  const html='<div>'+button('micMute',call.muted?'开麦':'闭麦')+button('micExit','退出语音')+'</div>'+rows.join('');
  if(menuContent!==html){menuContent=html;$('micMenu').innerHTML=html}
  paintLobbyMics();
  for(let i=1;i<room.roster.length;i++){
    const seat=(room.mySeat+i)%room.roster.length,p=call.peers.find(p=>p.seat===seat);
    const badge=$('seat'+i)?.querySelector('.voiceBadge');
    if(badge){badge.hidden=!p;badge.textContent=p?.muted?'静':'麦'}
  }
  paintSpeakers();
}

const faces=MiaoAI.faces;
const sticker=id=>img('emote-'+id)+'<span>'+faces[id]+'</span>';
const pickOne=list=>list[Math.floor(Math.random()*list.length)];
const floating=new Map();
const voiceSpeed=()=>onlineMode?1:settings.speed;
const canEmote=()=>!reconnecting&&!intro&&s?.phase!=='end'&&!!s?.p[0].alive;
let nextFace=0;
function toggleFaces(show){
  $('faces').hidden=!show;
  $('faceBtn').setAttribute('aria-expanded',String(show));
  $('faces').innerHTML=show?Object.keys(faces).map(id=>button('emote',sticker(id),'','data-face="'+id+'"')).join(''):'';
}
function clearFlash(key){
  const item=floating.get(key);
  if(!item)return;
  clearTimeout(item.timer);
  item.el.remove();
  floating.delete(key);
}
function clearTransient(){
  cancelAI();speak(0);onlineSpeech=null;
  voice?.silence();fx.clear('contact');toggleFaces(false);
  for(const key of floating.keys())clearFlash(key);
}
function resetParty(){
  clearTransient();
  nextFace=0;
  seatBubbles.clear();seatAnim.clear();
  $('arena').classList.remove('heartbeat');
  for(const badge of document.querySelectorAll('.debt'))badge.remove();
  $('faceBtn').disabled=$('faceBtn').hidden=true;
}
function flash(parent,key,cls,html,ms){
  if(!parent||!document.createElement)return;
  clearFlash(key);
  const el=document.createElement('div');
  el.className=cls;el.innerHTML=html;el.setAttribute('role','status');
  parent.appendChild(el);
  floating.set(key,{el,timer:setTimeout(()=>clearFlash(key),ms)});
  return el;
}
function showFace({seat,emoteId}){
  if(!s||s.phase==='end'||!Number.isInteger(seat)||!s.p[seat]?.alive||!Object.hasOwn(faces,emoteId)||paused||document.hidden)return;
  flash(seat?$('seat'+seat):$('you'),'face'+seat,'facePop',sticker(emoteId),2200);
}
function sendFace(id){
  toggleFaces(false);
  if(!canEmote()||now()<nextFace||!Object.hasOwn(faces,id))return;
  nextFace=now()+1500;
  if(onlineMode){onlineApi.send({type:'emote',emoteId:id});return}
  chat.emote(s.p[0].name,id);
  showFace({seat:0,emoteId:id});
  if(aiEnabled()&&!requestAI&&budget&&s.phase!=='reaction'){
    const bots=s.p.map((p,i)=>p.alive&&i).filter(Boolean);
    if(bots.length)ponder(pickOne(bots),faces[id]);
  }
}
function highlight(e,source,loss){
  if(paused||document.hidden||modal==='menu')return;
  const chain=s.pending?.chain?.length||1;
  const kind=({out:'boom',nope:'nope',attack:'attack',target:'attack',arranged:'alter',insert:'insert',peek:'peek',skip:'skip',reverse:'skip',defuse:'defuse',gift:'steal',steal:'steal'})[e.mode]||
    (e.mode==='note'&&['skip','reverse'].includes(source?.key)?'skip':null);
  if(kind)voice?.play(kind,voiceSpeed(),chain);
  if(e.mode==='out'){
    const p=s.p[e.who],n=p.defusedCount||0;
    const text=n?'扛过 '+n+' 颗雷，倒在第 '+(n+1)+' 颗！':pickOne(['没泻火，当场升天！','引线没剪断，已成烤猫！','把雷当罐头了！']);
    flash($('arena'),'out','outStrip','<span>💥 '+escapeText(p.name)+text+'</span><b>余 '+g.alive()+' 猫</b>',2200);
  }else if(e.mode==='steal'&&e.who!==0){
    const thief=htmlLabel(e.who),target=source?.target;
    if(loss){
      const action=source.key==='triple'?'用三张':'成对';
      flash($('arena'),'theft','theftStrip','🐾 '+thief+action+'偷走了你的'+
        '<b style="--tone:'+C[loss.type].color+'">「'+name(loss.type)+'」</b>',2400);
    }else if(target!=null&&target!==0){
      flash($('arena'),'theft','theftStrip',thief+'抢走'+htmlLabel(target)+'一张牌',2400);
    }
  }
}
function awards(){
  const medals=[];
  function most(field,title){
    const best=Math.max(...s.p.map(p=>p[field]||0));
    if(best)medals.push(title+' · '+s.p.filter(p=>p[field]===best).map(p=>escapeText(p.name)).join('、'));
  }
  most('defusedCount','拆弹专家');
  if(s.dead.length)medals.push('头号冤种 · '+escapeText(s.p[s.dead[0]].name));
  most('nopeCount','杠精之王');
  return medals.length?'<div class="medals">'+medals.map(t=>'<span>🏅 '+t+'</span>').join('')+'</div>':'';
}
const unlock=()=>{mixer.unlock();voice?.unlock()};
for(const type of ['pointerdown','keydown','touchend','click']){
  document.addEventListener(type,ev=>{if(ev.isTrusted)bgm?.unlock()},{passive:true});
}
document.addEventListener('pointerdown',()=>voice?.unlock(),{once:true,passive:true});
document.addEventListener('keydown',()=>voice?.unlock(),{once:true});
const sound=mode=>mixer.play(mode,settings.speed);
const memoryKey='miaoyu.game.v2:'+(globalThis.location?.pathname||'/');
const nav=MiaoNav.create({host:window,opened:()=>sheet.open||choosing,onBack:()=>{if(sheet.open)dismiss(true);else cancelTarget();if(choosing)nav.push()}});
// A terminal game is still the active game. Keep its receipt even between
// the final draw and the end animation. Only start() supersedes this save.
const vault=MiaoSession.vault(()=>sessionStorage,memoryKey);
const readSession=()=>vault.load();
const saveSession=()=>{if(!onlineMode)vault.save(g)};
function closeSheet(){
  if(modal)viewChange++;
  if(sheet.open){sheet.close();if(!choosing)nav.release()}
  if(modal==='menu'&&!paused)bgm?.resume();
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
  stopReactionCountdown();fx.clear();mixer.pause();bgm?.pause();clearTransient();
}
function resume(){
  if(document.hidden)return;
  const wasPaused=paused;paused=false;
  if(wasPaused){
    viewChange++;
    mixer.resume();if(modal!=='menu')bgm?.resume();
    syncReactionCountdown();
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
const htmlLabel=i=>escapeText(label(i));
function actionEffect(state,q){
  if(q.target!=null){
    const from=label(q.source),to=label(q.target);
    if(q.key==='swap_hand')return from+'与'+to+'互换全部手牌';
    if(q.key==='favor')return to+'选一张牌给'+from;
    if(q.key==='attack'||q.key==='target')return to+'接下来要打 '+(state.attacked?state.due+2:2)+' 个回合，'+from+'不用摸牌';
  }
  return (combos[q.key]||C[q.key]).hint;
}
function favorPrompt({source,target}){
  if(target===0)return '选一张牌给 '+label(source);
  return source===0?'等待 '+label(target)+' 选牌…':actionEffect(s,s.pending);
}
const current=()=>s.phase==='end'?s.winner:s.phase==='favor'?s.pending.target:s.phase==='reaction'?(g.humanAction()?0:s.pending.chain.at(-1)??s.actor):s.actor;
const canUse=key=>key&&(key==='five'?s.fiveEnabled&&g.reclaimOptions().length>0:!needsTarget(key)||g.targets(key).length>0);
const canBuildFive=()=>myTurn()&&s.fiveEnabled&&g.reclaimOptions().length>0&&
  new Set(s.p[0].h.map(c=>c.type)).size>=5;
const seatsLabel=n=>n+' 人局';
function controls(){
  $('seats').classList.toggle('room',!!onlineMode);
  $('pace').classList.toggle('default-speed',settings.speed===1);
  $('historyIcon').innerHTML=icon('history');
  if(onlineMode&&onlineRoom){
    $('seats').innerHTML='<span>房号 '+escapeText(onlineRoom.code)+'</span>';
    $('seats').setAttribute('aria-label','房间号 '+onlineRoom.code+'，点击复制邀请链接');
    $('pace').hidden=true;
  }else{
    const nextSpeed=nextPace(settings.speed);
    $('pace').hidden=presentation!=='play';
    $('pace').innerHTML='<span>电脑</span> <b>'+settings.speed+'×</b>';
    $('pace').setAttribute('aria-label','电脑速度 '+settings.speed+' 倍，点击切换到 '+nextSpeed+' 倍');
    $('seats').innerHTML='<span>'+seatsLabel(s.n)+'</span>'+icon('chevron');
    $('seats').setAttribute('aria-label',seatsLabel(s.n)+'，切换人数或重新开局');
  }

  $('spread').setAttribute('aria-label','摊开全部手牌，只有你能看到');
  if(modal==='menu')showMenu(true);
}
function setPace(speed){
  if(!validPace(speed)||speed===settings.speed)return;
  settings.speed=speed;settings.preference=speed;storage.write('speedChoiceR11',speed);
  controls();commands();notice('电脑速度 '+speed+'×'+(speed===.5?' · 慢速':''));
  if(!sheet.open&&s.phase!=='end'&&!g.humanAction()&&(s.p[0].alive||shownOut))schedule();
}
function audioControls(){
  const track=(id,title,on,level)=>{
    const percent=Math.round(level*100);
    return '<div class="audioTrack">'+button(id,title+'<span>'+(on?'开':'关')+'</span>','','aria-pressed="'+on+'"')+
      '<input type="range" min="0" max="100" value="'+percent+'" data-track="'+id+'" aria-label="'+title+'音量" aria-valuetext="'+percent+'%">'+
      '<output>'+percent+'%</output></div>';
  };
  return '<div class="audioControls" role="group" aria-label="声音设置">'+
    track('sound','牌桌音效',settings.sound,mixer.volume)+
    track('voice','角色语音',!!voice?.enabled,voice?.volume??0)+
    track('bgm','背景音乐',!!bgm?.enabled,bgm?.volume??0)+'</div>';
}
function showMenu(keep=false){
  voice?.stop();bgm?.pause();
  if(onlineMode&&onlineRoom){
    const takeover=onlineRoom.isHost&&s.phase!=='end'?s.p.map((p,i)=>
      i&&p.kind==='human'&&(!p.connected||p.takeover)?
        button('toggleTakeover',(p.takeover?'取消托管':'AI 托管')+' · '+escapeText(p.name),'','data-index="'+i+'"'):'').join(''):'';
    open('menu','好友房 · '+escapeText(onlineRoom.code),
      '<div class="menuOptions">'+
        (onlineRoom.isHost?aiButton():'')+
        takeover+button('copyInvite',icon('plus')+'复制邀请链接')+
        button('codex',icon('cards')+'卡牌图鉴')+
        button('rules',icon('cards')+'玩法规则')+
        button('history',icon('history')+'查看牌谱')+
        audioControls()+
      '</div><p class="captionText muted">好友联机房间 · 刷新或切微信可自动重连原席位。</p>'+
      '<div class="actions">'+(onlineRoom.isHost&&s.phase==='end'?cta('backToLounge','回房间大厅','ghost'):'')+cta('leaveRoom','离开房间','ghost')+cta('close','继续牌局','cool')+'</div>',keep);
    return;
  }
  const choices=PACE.map(rate=>button('speedChoose',rate+'×'+(rate===.5?'<small>慢速</small>':''),'',
    'data-speed="'+rate+'" aria-label="'+rate+' 倍速'+(rate===.5?'，慢速':'')+'" aria-pressed="'+(rate===settings.speed)+'"')).join('');
  open('menu','牌桌菜单',
    '<div class="menuOptions">'+
      button('codex',icon('cards')+'卡牌图鉴')+
      button('rules',icon('cards')+'玩法规则')+
      button('history',icon('history')+'查看牌谱')+
      aiButton()+
      '<div class="speedOptions" role="group" aria-label="电脑速度"><strong>电脑速度</strong><div>'+choices+'</div><p>0.5× 放慢电脑操作，你照常出牌。</p></div>'+
      audioControls()+
    '</div><details class="installNote"><summary>添加到手机主屏幕</summary><p>iPhone：在 Safari 点「分享」→「添加到主屏幕」。安卓：在 Chrome 菜单找「安装应用」或「添加到主屏幕」。浏览器提供的选项可能不同。</p><p>横屏更适合看手牌，竖屏也能玩。请联网打开；独立窗口可能需要重新登录，旧标签页的牌局不会同步过去。</p></details><p class="captionText muted">单机牌桌 · 你和 '+(s.n-1)+' 位电脑玩家。打开菜单时暂停。</p>'+
    '<div class="actions">'+(s.phase==='reclaim'?'':cta('home','返回主页','ghost')+cta('seat','换人数','ghost'))+cta('close','继续牌局','cool')+'</div>',keep);
}
function notice(msg){
  clearTimeout(noticeID);$('notice').textContent=msg;$('notice').classList.add('on');
  noticeID=setTimeout(()=>$('notice').classList.remove('on'),1600);
}
function cancelTimer(){if(requestAI)cancelAI();clearTimeout(timer);timer=0;generation++}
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
  if(onlineMode||paused||sheet.open||document.hidden||!s||intro||s.phase==='end'||g.humanAction())return;
  lastBotWaitChanged=changed;
  const reaction=s.phase==='reaction';
  let decision,ready;
  const play=choice=>commit(()=>{
    const serial=s.serial;
    if(!choice||!g.aiChoice(choice.index))return g.advanceBots();
    // Like advanceBots, absorb private passes until a public event or human prompt.
    if(reaction&&s.serial===serial&&!g.humanAction())return g.advanceBots();
    if(choice.vetoQuip)speak(choice.seat,chat.say(choice.seat,s.p[choice.seat].name,'nope',choice.vetoQuip,now()));
    return true;
  },true);
  const pace=botPace(s,settings.speed,changed);
  const fast=aiEnabled()&&budget>0&&(s.phase==='turn'||s.phase==='defuse');
  after(Math.max(fx.delay(),fast?Math.min(pace,320):pace),()=>{
    // A private veto opportunity must never extend the public reaction beat.
    if(reaction){
      requestAI?.abort();requestAI=null;
      return play(ready);
    }
    if(!decision)return play();
    const guard=generation;
    decision.then(choice=>{if(guard===generation)play(choice)});
  });
  if(aiEnabled()){
    decision=ponder(reaction?MiaoAI.responder(g):s.actor);
    if(reaction)decision?.then(choice=>{ready=choice});
  }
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
  clearStolenGhost();
  roundNumber++;heldPress=false;
  const restarted=!!s,refocus=byKeys&&restarted;
  cancelTimer();gesture?.abort(false);removeTarget();closeSheet();
  selected=[];spread=false;fiveMode=false;reclaimId=null;shownOut=false;finishOffered=false;shownChoice=-1;
  fx.clear();mixer.silence();centerKey='';stackKey=null;seatBubbles.clear();seatAnim.clear();hoverHandIdx=-1;$('notice').classList.remove('on');
  g=restored||MiaoSession.create(n);personas=g.personas;chat=MiaoAI.createChat();budget=MiaoAI.roundBudget;s=g.s;
  protect(restarted?280:0);storage.write('seats',n);
  settings.speed=validPace(settings.preference)?settings.preference:1;lastBotWaitChanged=true;
  stagePresentation('play');controls();saveSession();$('scrollHand').scrollLeft=0;
  // The replay seed reconstructs every hand and must never be a network identifier.
  aiRound=globalThis.crypto?.getRandomValues?Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-'):String(Math.random()).slice(2);
  try{
    if(restored)aiRound=sessionStorage.getItem(memoryKey+'.aiRound')||aiRound;
    sessionStorage.setItem(memoryKey+'.aiRound',aiRound);
  }catch{}
  hasAITrace=false;
  try{hasAITrace=!!restored&&sessionStorage.getItem(memoryKey+'.trace')===aiRound}catch{}
  if(!restored&&!reduced.matches&&!paused&&!document.hidden){
    deal();return;
  }
  render();
  if(restored&&s.phase!=='end'&&s.serial>1)notice('已恢复上一局 · '+n+' 人桌');
  resumeTable();if(refocus||byKeys)focusDesk();
}
function playActionSummary(face){
  if(!face)return '';
  if(face.mode==='defuse')return '踩雷！消耗 1 张泻火';
  if(face.mode==='out')return '触雷出局';
  if(face.mode==='nope')return s.pending?.negated?'否决 → 动作失效':'反否决 → 恢复生效';
  if(face.mode==='reclaim')return '从弃牌堆取回';
  const n=face.faces.length,t=face.faces.at(-1);
  if(face.mode==='attack')return '攻击 · 连打';
  if(n===2&&face.mode==='play')return '对子 · 随机抢牌';
  if(n===3&&face.mode==='play')return '三张 · 点名要牌';
  if(n===5&&face.mode==='play')return '五种牌 · 换弃牌';
  return '打出「'+name(t)+'」';
}
function renderDiscardStack(topCount){
  const host=$('discardStack');
  if(!host)return;
  const hist=s.discard.slice(0,Math.max(0,s.discard.length-topCount)).slice(-5);
  const sig=hist.map(c=>c.id).join('.');
  if(sig===stackKey)return;
  stackKey=sig;
  host.innerHTML=hist.map((c,idx)=>{
    const angle=((c.id*37+idx*19)%27)-13;
    const ox=((c.id*17)%13)-6,oy=((c.id*29)%11)-5;
    return '<div class="stackCard" style="--sx:'+ox+'px;--sy:'+oy+'px;--stilt:'+angle+'deg;z-index:'+(idx+1)+'">'+card(c.type)+'</div>';
  }).join('');
}
let badgeTimer;
function showCenter(){
  const center=$('centerPlay'),face=s.face;
  const types=face?.faces||[];
  $('stage').classList.toggle('vacant',!types.length);
  center.classList.toggle('shown',!!types.length);
  center.classList.remove('unplayed');
  const sig=(face?.num||0)+':'+types.join('.');
  if(sig!==centerKey){
    centerKey=sig;
    const baseTilt=face?((face.num*23)%13)-6:0;
    center.innerHTML=types.length?types.map((type,i,a)=>card(type,{act:'preview',label:'查看桌面牌：'+name(type)})
      .replace('--tone:','--shift:'+((i-(a.length-1)/2)*19)+'%;--tilt:'+(baseTilt+(i-(a.length-1)/2)*11)+'deg;--tone:')).join(''):
      '<span class="empty">'+icon('paw')+'<span>出牌区</span></span>';
  }
  renderDiscardStack(types.length);
  const badge=$('playedBy');
  const highlight=face&&face.num===s.event.num&&(
    ['nope','defuse','out','attack'].includes(face.mode)||
    face.mode==='play'&&([2,3].includes(types.length)||['attack','target','catomic','swap_hand'].includes(types[0])));
  if(highlight){
    if(badge.dataset.event!==String(face.num)){
      clearTimeout(badgeTimer);
      badge.classList.remove('arriving');
      badge.dataset.event=String(face.num);
      badge.hidden=false;
      badgeTimer=setTimeout(()=>{badge.hidden=true},1600);
    }
    badge.classList.remove('unstaged');
    badge.dataset.mode=face.mode;
    badge.innerHTML='<span class="byAv">'+avatar(face.who)+'</span><b>'+escapeText(label(face.who))+'</b><em>'+escapeText(playActionSummary(face))+'</em>';
  }else{
    badge.hidden=true;
    delete badge.dataset.event;
    badge.textContent='';
  }
  $('lastPlay').hidden=true;
  $('message').hidden=false;
  $('ticker').setAttribute('aria-label',lineFor(s.event)+'，查看牌局记录');
}
function status(){
  const who=current(),wait=!intro&&!g.humanAction()&&s.phase!=='end';
  $('current').classList.toggle('waiting',wait);
  const remaining=reactionTime();
  $('current').classList.toggle('timed',wait&&remaining>0);
  const debt=s.attacked&&s.phase==='turn'?'<span>还欠 '+s.due+' 回合</span>':'';
  const message=intro?'发牌中 · '+intro.counts[0]+'/'+intro.each:
    s.phase==='end'?htmlLabel(s.winner)+'获胜':
    choosing?(aim===null?($('moreTargets').hidden?'请选择对手':'选对手 · 可横滑'):wideView()&&ask?button('wanted','向'+htmlLabel(aim)+'要「'+name(ask)+'」 · 更改'):'目标 · '+htmlLabel(aim)):
    s.phase==='reaction'?(g.humanAction()?'要拦截吗？':'等待回应'+seconds(remaining)):
    s.phase==='favor'?escapeText(favorPrompt(s.pending)):
    s.phase==='alter'?htmlLabel(who)+'重排中':
    s.phase==='reclaim'?(!who?'从弃牌堆选一张':htmlLabel(who)+'正在选弃牌'):
    s.phase==='defuse'?(s.actor?htmlLabel(who)+'正在藏牌':'炸弹放在哪？'):
    (s.dir===-1?'↺ ':'')+(!who?(s.turn===1&&s.serial===1?'你先手':'你的回合'):htmlLabel(who)+'的回合')+debt;
  if($('current').innerHTML!==message)$('current').innerHTML=message;
}
function drawBombChance(bombs,deckLen,draws=1){
  if(bombs<=0||deckLen<=0)return 0;
  if(bombs>=deckLen)return 100;
  let safe=1;
  const steps=Math.min(draws,deckLen);
  for(let i=0;i<steps;i++)safe*=Math.max(0,deckLen-bombs-i)/(deckLen-i);
  return Math.min(100,Math.max(1,Math.round((1-safe)*100)));
}
function riskBadgeHtml(bombs,deckLen){
  const knownTop=!intro&&s.p[0].alive?s.p[0].known[0]:null;
  const p1=drawBombChance(bombs,deckLen,1);
  const due=myTurn()&&s.attacked&&s.due>1?s.due:1;
  const pDue=due>1?drawBombChance(bombs,deckLen,due):p1;
  let level='low',copy='';
  if(knownTop?.type==='bomb'){
    level='hot';
    copy='<span class="riskTag">牌顶必雷</span><b>100%</b>';
  }else if(knownTop){
    level=p1>=30?'warm':'low';
    copy='<span class="riskSafe">牌顶安全</span><small>堆内 '+p1+'%</small>';
  }else{
    level=pDue>=30?'hot':pDue>=15?'warm':'low';
    copy=due>1
      ?bombs+'/'+deckLen+' · 连抽'+due+'张 <b>'+pDue+'%</b>'
      :bombs+'/'+deckLen+' · <b>'+p1+'%</b>';
  }
  return {
    level,danger:knownTop?knownTop.type==='bomb':pDue>=35,
    html:'🔥<span class="riskCopy">'+copy+'</span><span class="riskBars" data-level="'+level+'" aria-hidden="true"><i></i><i></i><i></i></span>'
  };
}
function miniFanHtml(count){
  const shown=Math.min(5,count);
  const slivers=Array.from({length:shown},(_,k)=>{
    const off=k-(shown-1)/2;
    return '<i style="--mf-rot:'+(off*11)+'deg;--mf-x:'+(off*4)+'px"></i>';
  }).join('');
  return '<span class="miniFan" aria-hidden="true">'+slivers+'</span><span class="handCount">'+count+'</span>';
}
function board(){
  const available=canEmote();
  $('faceBtn').disabled=$('faceBtn').hidden=!available;
  if(!available&&!$('faces').hidden)toggleFaces(false);
  const who=intro?-1:current(),quench=s.phase==='defuse'&&!s.actor;
  $('arena').classList.toggle('crowded',s.n>5);
  $('stage').classList.toggle('quenched',quench);
  $('splash').hidden=!quench;
  const oppCount=s.p.length-1,midOpp=(oppCount-1)/2;
  const tNow=now();
  const debt=i=>!intro&&s.phase!=='end'&&s.actor===i&&s.due>=2?'<i class="debt">×'+s.due+'</i>':'';
  const defuseCounts=s.p.map((p,idx)=>Number.isInteger(p.defusedCount)?p.defusedCount:s.log.reduce((m,e)=>m+(e.who===idx&&e.mode==='defuse'?1:0),0));
  $('opponents').innerHTML=s.p.slice(1).map((p,j)=>{
    const i=j+1,lit=s.phase!=='end'&&i===who&&p.alive,shown=intro?intro.counts[i]:p.h.length;
    const dist=oppCount>2?Math.abs(j-midOpp)/Math.max(1,midOpp):0;
    const arcY=Math.round(dist*dist*(oppCount>4?9:6))+'px';
    const bub=seatBubbles.get(i);
    const liveBub=bub&&bub.until>tNow?bub:null;
    const anim=seatAnim.get(i);
    const liveAnim=anim&&anim.until>tNow?' '+anim.cls:'';
    const bombed=defuseCounts[i]||0;
    const bombedBadge=p.alive&&bombed>0?'<span class="bombMark" title="已被炸 '+bombed+' 次（用过 '+bombed+' 张泻火）" aria-hidden="true">💣'+bombed+'</span>':'';
    const offTag=onlineMode&&p.kind==='human'&&p.connected===false?'<span class="offDot" aria-hidden="true">离线</span>':'';
    const bubbleHtml=liveBub?'<span class="seatBubble" data-mode="'+liveBub.mode+'">'+escapeText(liveBub.text)+'</span>':
      (lit&&!intro?'<span class="seatBubble thinking" aria-hidden="true">'+(onlineMode&&p.kind==='human'?'思考中…':'思考中…')+'</span>':'');
    return '<div class="opponent'+(lit?' lit':'')+(p.alive?'':' dead')+liveAnim+'" id="seat'+i+'" style="--seat-arc:'+arcY+'" aria-label="'+(onlineMode&&p.kind==='human'?'玩家 ':'电脑 ')+escapeText(p.name)+'，'+(p.alive?shown+' 张手牌'+(bombed?'，已炸过 '+bombed+' 次':''):'已出局')+(lit?'，正在行动':'')+'">'+
      '<span class="portrait">'+avatar(i)+debt(i)+bombedBadge+(onlineMode?'<span class="voiceBadge" hidden></span>':'')+offTag+(p.alive?'':'<span class="koStamp" aria-hidden="true">已炸飞</span>')+'</span><strong>'+escapeText(p.name)+'</strong><b>'+(p.alive?miniFanHtml(shown):'出局')+'</b>'+bubbleHtml+'</div>';
  }).join('');
  placeSpeech();
  if(onlineMode&&rtc)paintVoice();
  for(let i=1;i<s.n;i++){
    const bubble=floating.get('face'+i)?.el;
    if(bubble)$('seat'+i).appendChild(bubble);
  }
  const bombs=Math.max(0,g.alive()-1-(s.phase==='defuse'?1:0)),deckLen=intro?intro.total-intro.sent:s.deck.length;
  $('remaining').textContent=deckLen+' 张';
  $('stock').style?.setProperty?.('--deck-depth',String(Math.max(1,Math.min(6,Math.ceil(deckLen/10)))));
  const riskInfo=riskBadgeHtml(bombs,deckLen);
  $('arena').classList.toggle('heartbeat',myTurn()&&riskInfo.danger);
  $('risk').innerHTML=riskInfo.html;
  if($('risk').dataset)$('risk').dataset.level=riskInfo.level;
  if($('stage').dataset)$('stage').dataset.tension=riskInfo.level==='low'?'':riskInfo.level;
  $('stock').disabled=!myTurn()||choosing;
  const text=intro?'按座位轮流发牌':lineFor(s.event);
  if($('message').textContent!==text)$('message').textContent=text;
  const prevEl=$('prevMsg');
  if(prevEl){
    const prevEv=!intro&&s.log[1]?lineFor(s.log[1]):'';
    prevEl.textContent=prevEv;
    prevEl.hidden=!prevEv;
  }
  showCenter();
  const myBombed=defuseCounts[0]||0;
  $('self').className='self'+(who===0&&s.phase!=='end'?' lit':'');
  $('self').innerHTML=avatar(0)+debt(0)+'<span>你 <b>'+(intro?intro.counts[0]:s.p[0].h.length)+'</b><small> 张</small>'+(myBombed?'<em class="selfBomb" title="你已被炸 '+myBombed+' 次">💣'+myBombed+'</em>':'')+'</span>';
  $('spread').textContent='展开 '+s.p[0].h.length+' 张';
  $('spread').disabled=!!intro||!s.p[0].h.length;
  status();
}
let handSteps=[];
function resizeHand(){
  const n=hand.children.length;if(!n||!hand.firstElementChild.classList.contains('card'))return;
  const width=$('scrollHand').clientWidth;
  hand.style.setProperty('--rail-cardw',MiaoHand.cap(width)+'px');
  const cardWidth=hand.firstElementChild.offsetWidth;
  // Group only revealed faces. A draw must stay anonymous until the flip.
  const cards=Array.from(hand.children);
  const offsets=[0];
  for(let i=0;i<n;){
    const type=cards[i].dataset.type;
    let end=i+1;
    while(type&&end<n&&cards[end].dataset.type===type)end++;
    for(let j=i;j<end;j++){
      const el=cards[j],twin=j>i;
      el.classList.toggle('twin-head',!twin&&end-i>1);
      el.classList.toggle('twin-card',twin);
      if(end-i>1)el.dataset.twinCount=String(end-i);
      else delete el.dataset.twinCount;
      if(j)offsets.push(offsets[j-1]+Math.max(44,Math.round(cardWidth*(twin ? .66 : .92))));
    }
    i=end;
  }
  // Compress only the space above the touch floor, preserving tighter pairs.
  const margin=Math.max(8,Math.ceil(cardWidth*.075));
  const available=width-cardWidth-2*margin,span=offsets[n-1],floor=Math.max(38,Math.round(cardWidth*.41));
  const compact=span>available&&n<=(width>=900?10:8)&&available>=floor*(n-1);
  if(compact){
    const ratio=(available-floor*(n-1))/(span-floor*(n-1));
    for(let i=1;i<n;i++)offsets[i]=Math.round(i*floor+(offsets[i]-i*floor)*ratio);
  }
  const total=offsets[n-1]+cardWidth,pad=Math.max(margin,(width-total)/2);
  const extent=Math.max(width,total+2*margin),overflow=extent>width;
  handSteps=offsets.slice(1).map((x,i)=>x-offsets[i]);
  $('scrollHand').classList.toggle('dense',n>=7&&width<=480);
  hand.classList.toggle('compact',compact);
  hand.classList.remove('indexed');
  hand.style.width=extent+'px';
  stolenGhost?.style.setProperty('--extent',extent+'px');
  $('scrollHand').classList.toggle('overflowing',overflow);
  const mid=(n-1)/2,wide=wideView();
  cards.forEach((el,i)=>{
    const step=i<n-1?offsets[i+1]-offsets[i]:cardWidth;
    el.classList.toggle('tucked',step<cardWidth*.85);
    el.style.setProperty('--exposed',step+'px');
    el.style.setProperty('--x',pad+offsets[i]+'px');
    const off=overflow||!mid?0:(i-mid)/mid;
    el.style.setProperty('--tilt',(off*(wide?3:5)).toFixed(2)+'deg');
    el.style.setProperty('--drop',(off*off*(wide?3:7)).toFixed(1)+'px');
    el.style.setProperty('--push','0px');
  });
  applyHandPush();
}
function applyHandPush(){
  const cards=[...hand.children].filter(el=>el.classList?.contains('card'));
  const overflow=$('scrollHand').classList.contains('overflowing');
  const active=selected.length===1?cards.findIndex(el=>Number(el.dataset.id)===selected[0]):-1;
  // Keep both ends anchored. Give the raised face and its neighbour room,
  // taking only spare width from the other gaps, even on scrollable rails.
  const extra=handSteps.map((step,i)=>active>=0&&(i===active||i===active+1)?Math.max(0,(i===active?60:50)-step):0);
  const spare=handSteps.map((step,i)=>extra[i]?0:Math.max(0,step-32));
  const available=spare.reduce((sum,x)=>sum+x,0),needed=extra.reduce((sum,x)=>sum+x,0);
  const shift=Math.min(available,needed);
  let push=0;
  cards.forEach((el,i)=>{
    const start=Math.round(push);
    if(shift&&i<handSteps.length)push+=shift*(extra[i]/needed-spare[i]/available);
    const edge=hand.classList.contains('compact')&&(i===0||i===cards.length-1);
    const d=i-hoverHandIdx;
    const hover=!selected.length&&!overflow&&!edge&&hoverHandIdx>=0;
    const dx=hover?Math.sign(d)*(Math.abs(d)===1?12:Math.abs(d)===2?5:0):start;
    el.style.setProperty('--push',dx+'px');
    if(i<handSteps.length)el.style.setProperty('--exposed',(handSteps[i]+Math.round(push)-start)+'px');
  });
}
let handRound=null;
function renderHand(freshId){
  if(intro){
    hand.innerHTML=Array.from({length:intro.each},()=>'<button class="card dealing-slot" type="button" aria-hidden="true" disabled tabindex="-1"></button>').join('');
    resizeHand();return;
  }
  const p=s.p[0],h=sorted();
  // Replacing the buttons restarts their fan transitions even on an opponent's draw.
  // Compare the visible slots, since room snapshots also replace the card objects.
  if(handRound===roundNumber&&h.length&&h.length===hand.children.length&&h.every((c,i)=>{
    const slot=hand.children[i];
    return slot.dataset.id===String(c.id)&&slot.dataset.type===c.type;
  })){
    if(h.some((c,i)=>hand.children[i].classList.contains('chosen')!==selected.includes(c.id)))syncHandSelection();
    return;
  }
  handRound=roundNumber;
  const container=$('scrollHand'),scroll=container.scrollLeft;
  if(!h.length){stolenGhost?.style.setProperty('--extent','100%');container.classList.remove('overflowing','dense','edge-left','edge-right');hand.style.width='100%';hand.innerHTML='<div class="emptyhand">'+img(p.alive?17:19)+(p.alive?'手里没牌了，轮到时直接摸牌。':'已出局，可观战至最后一位胜出。')+'</div>';return}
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
  if(fiveMode)return k==='five'?'<b>五种牌</b> · 付五张 · 从弃牌堆拿回一张':'已选 '+cs.length+'/5 · 五张牌名都不同';
  if(k&&needsTarget(k)&&!g.targets(k).length)return '对手已没牌，换一张或直接摸牌';
  if(combos[k])return '<b>'+name(k)+'</b> · '+combos[k].hint;
  if(!cs.length){
    if(!s.p[0].h.length)return '摸一张牌，结束这个回合';
    if(s.turn>1)return '';
    if($('scrollHand').classList.contains('overflowing'))return '<span class="firstMove"><span>上滑甩牌或点牌再出 · 摸牌结束回合</span><span>左右滑看牌 · 或点「展开」</span></span>';
    return '上滑甩牌直接出 · 点牌也能选 · 不出就摸牌';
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
  hint.classList?.toggle('warn-pill',myTurn()&&!choosing&&cs.length>0&&!canUse(key));
  const singleCat=!fiveMode&&cs.length===1&&cats.includes(cs[0].type);
  const inspect=cs.length?button('inspect','牌面说明','inspectLabel','aria-label="牌面说明：'+name(cs[0].type)+'"'):'';
  const info=cs.length?'<span class="teachSelection"><span class="teachCopy">'+(singleCat
    ?'<b>'+name(cs[0].type)+'</b> · 普通猫<span class="teachFix">不能出：再选一张同名猫或百搭猫</span>'
    :suggestText(cs))+'</span>'+inspect+'</span>':suggestText(cs);
  status();
  if(intro){act.innerHTML='<span></span>'+cta('skipOpening','跳过发牌','ghost')+'<span></span>';hint.textContent='每个座位轮流发一张';return}
  const small=(a,t,d=false)=>cta(a,t,'ghost small',d),trace=s.phase==='favor'?'<span></span>':small('history','牌谱');
  const clear=small('clear','取消',!cs.length);
  if(s.phase==='end'){
    act.innerHTML=(onlineMode?(onlineRoom.isHost?small('backToLounge','返回房间'):trace):small('seat','换人数'))+rematchButton()+small('finish','结算');
    hint.textContent='本局已结束 · '+label(s.winner)+'获胜';return;
  }
  if(!s.p[0].alive){
    act.innerHTML=onlineMode?trace+cta('wait','观战中','ghost',true)+small('copyInvite','邀请好友'):trace+cta('again','再来一局')+small('speed',settings.speed+'× 倍速');
    hint.textContent='观战中 · 还剩 '+g.alive()+' 位玩家';return;
  }
  if(!g.humanAction()){
    act.innerHTML=trace+cta('wait','等待中','ghost',true)+(onlineMode?small('copyInvite','邀请好友'):small('speed',settings.speed+'× 倍速'));
    hint.textContent=s.phase==='favor'?'由被索要者决定交哪张牌':
      onlineMode?'等待 '+label(current())+' 行动 · 可查看手牌':'电脑行动中 · 可查看手牌或调速';return;
  }
  if(choosing){
    const missing=key==='triple'&&!ask;
    act.innerHTML=small('cancel',g.targets(key).length===1?'取消':'返回选牌')+cta(missing?'wanted':'commit',missing?'选择牌名':'确认出牌','',aim===null,'play')+small('draw','摸牌',true);
    hint.innerHTML=aim===null?'在头像下方点选对手':
      key==='triple'?(ask?button('wanted','向 '+htmlLabel(aim)+' 要「'+name(ask)+'」 · 更改'):'再选要索取的牌名'):
      name(key)+' → '+htmlLabel(aim)+' · 确认后才会打出';
    return;
  }
  switch(s.phase){
    case 'reaction':{
      const q=s.pending;
      act.innerHTML=small('pass','放行')+cta('nope',q.negated?'反'+name('nope'):name('nope'),'hot')+small('info','详情');
      hint.innerHTML=htmlLabel(q.source)+'的「'+q.title+'」'+(q.target!==null?' → '+htmlLabel(q.target):'')+(q.negated?' 已被拦 · 可恢复':q.chain?.length?' 已恢复 · 可再拦':' 尚未生效');
      break;
    }
    case 'favor':
      act.innerHTML=clear+cta('give','交给'+htmlLabel(s.pending.source),'',cs.length!==1,'play');
      hint.innerHTML=cs.length?'<span class="teachSelection"><span>将交出「'+name(cs[0].type)+'」</span>'+inspect+'</span>':'点选手牌后确认，或直接上滑交牌';break;
    case 'defuse':
      act.innerHTML=small('top','牌顶')+cta('place','选位置','cool')+small('bottom','牌底');
      hint.textContent=s.due>1?'选位置后确认 · 下个回合还是你':'选择位置后再确认 · 仅你可见';break;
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
function syncHandSelection(){
  hand.querySelectorAll('button').forEach(el=>{
    const chosen=selected.includes(Number(el.dataset.id));
    el.classList.toggle('chosen',chosen);el.setAttribute('aria-pressed',String(chosen));
    if(chosen&&!el.querySelector('.choice'))el.insertAdjacentHTML('beforeend','<span class="choice">'+icon('check')+'</span>');
    else if(!chosen)el.querySelector('.choice')?.remove();
  });
  applyHandPush();
}
function updateChosen(){
  syncHandSelection();showCenter();commands();
  if(!inspector.hidden&&selected.length)showInspector(pickCards().at(-1).type);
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
function effects(e,source,from,freshId,loss){
  highlight(e,source,loss);
  const {mode,who}=e,speed=normalMotionPace(settings.speed),beat=interval(s,speed,true);
  const chain=mode==='nope'?s.pending?.chain?.length||0:0;
  if(e.faces.length){
    fx.clear('contact');clearFlash('chain');
    $('motions').querySelector('.vfx-nope-slash')?.remove();
  }
  if(paused||document.hidden)return;
  const showSeal=()=>{
    if(chain<2)return;
    const arena=$('arena'),pile=rect($('centerPlay')),box=rect(arena);
    const seal=flash(arena,'chain','nopeSeal','否决 ×'+chain,1450);
    // The upper seats can occupy more than 24% on a short phone.
    seal.style.setProperty('--seats',Math.round(rect($('opponents')).bottom-box.top)+'px');
    seal.style.setProperty('--pile-x',Math.round(pile.left+pile.width/2-box.left)+'px');
  };
  if(reduced.matches){sound(mode);showSeal();return}
  let contactMs=0,thrown=false;
  const ticker=$('ticker');
  const stock=rect($('stock')),pile=$('centerPlay'),params={mode,speed,beat};
  const fromBottom=source?.key==='bottom',drawOrigin=fromBottom?fx.bottomOrigin(stock):stock;
  const send=(origin,dest,el=null,type=null,kind='draw')=>{
    if(origin&&dest)fx.fly([{source:origin,dest,target:el,type,kind}],params);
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
    fx.fly(items,{...params,
      onThrow:timing=>{thrown=true;contactMs=timing.contactMs;mixer.play('throw',settings.speed,timing)},
      onLand:timing=>{contactMs=timing.contactMs}
    });
  }
  if(mode==='play'&&!thrown)mixer.play('play',settings.speed,{contactMs});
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
          target.setAttribute('data-kind',cardKind(type));
          target.setAttribute('data-length',String(c.name.length));
          target.style.setProperty('--tone',c.color);
          target.innerHTML=cardFace(type,true);
          target.setAttribute('aria-label',name(type)+'，'+c.hint);
          target.removeAttribute('aria-disabled');
          target.classList.remove('awaiting-face');
          target.classList.add('fresh');
          resizeHand();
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
      else if(loss){
        send(loss.origin||seat(0),seat(recipient),null,loss.type,'stolen');
        for(const el of hand.children){
          const left=loss.positions.get(el.dataset.id);
          if(left!=null)fx.closeGap(el,left-rect(el).left);
        }
      }else send(!donor&&from.length?from[0]:seat(donor),seat(recipient));
    }
  }else if(mode==='reclaim'&&!who)pickup(rect(pile));
  else if(mode==='swap_hand'&&source?.target!=null){
    send(seat(who),seat(source.target));send(seat(source.target),seat(who));
  }else if(mode==='reverse'&&!reduced.matches){
    $('current').animate?.([{opacity:.35,transform:'translateX(8px)'},{opacity:1,transform:'none'}],{duration:240});
  }else if(['shuffle','catomic','swap_tb'].includes(mode))fx.mix($('stock'),stock,speed);
  else if(mode==='insert')send(seat(who),stock);
  if(fromBottom&&(mode==='out'||mode==='defuse'))fx.bottomCue(stock,speed);
  if(mode==='defuse')fx.flourish({...params,pile:rect(pile)});
  if(mode==='nope'){
    const badge=$('playedBy');
    badge.style.setProperty('--badge-delay',contactMs+75+'ms');
    badge.classList.add('arriving');
  }
  const hitSeat=resolveTargetSeat(e,source);
  fx.atContact(contactMs,()=>{
    if(mode!=='play'&&mode!=='attack')sound(mode);
    const dest=rect(pile);
    if(e.faces.length)pulseClass(pile,'pile-slap',165);
    launchStageVfx(mode,dest,stock,fromBottom);
    if(mode==='nope')showSeal();
    else if(mode==='attack')launchTargetArc(dest,who,mode);
    else if(mode==='out')pulseClass(who?$('seat'+who):$('self'),'seat-hit',320);
    else if(hitSeat!=null&&hitSeat!==who&&mode!=='play')launchTargetArc(seat(who),hitSeat,mode);
  });
  ticker.classList.remove('flash');void ticker.offsetWidth;ticker.classList.add('flash');
}
function launchStageVfx(mode,pileRect,stockRect,fromBottom){
  if(reduced.matches)return;
  const layer=$('motions');if(!layer?.appendChild)return;
  const cx=r=>r.left+r.width/2,cy=r=>r.top+r.height/2;
  const spawn=(cls,x,y,size,ttl)=>{
    const el=document.createElement('div');
    el.className='vfx-burst '+cls;
    el.setAttribute('aria-hidden','true');
    Object.assign(el.style,{left:x.toFixed(1)+'px',top:y.toFixed(1)+'px',width:size+'px',height:size+'px'});
    layer.appendChild(el);
    setTimeout(()=>el.remove(),ttl);
  };
  if(pileRect?.width){
    const px=cx(pileRect),py=cy(pileRect),w=pileRect.width;
    if(mode==='play'||mode==='reclaim'){
      spawn('vfx-land-ring',px,py+pileRect.height*.27,Math.round(w*1.56),240);
    }else if(mode==='out'){
      spawn('vfx-bomb-wave',px,py,Math.round(w*1.72),250);
    }else if(mode==='defuse'){
      spawn('vfx-defuse-wave',px,py,Math.round(w*1.45),430);
    }else if(mode==='nope'){
      spawn('vfx-nope-slash',px,py,Math.round(w*1.45),230);
    }
  }
  if(stockRect?.width){
    const sx=cx(stockRect),sy=cy(stockRect),ss=Math.round(stockRect.width*1.35);
    if(mode==='shuffle')spawn('vfx-shuffle-swirl',sx,sy,ss,560);
    else if(mode==='peek')spawn('vfx-peek-scan',sx,sy,ss,560);
    else if(fromBottom)spawn('vfx-bottom-sweep',sx,stockRect.bottom-6,Math.round(stockRect.width*1.2),420);
  }
}
function resolveTargetSeat(e,source){
  if(e.mode==='attack')return e.who; // Resolution records the recipient.
  if(e.mode==='play')return s.pending?.target;
  if(e.mode==='steal')return source?.target;
  if(e.mode==='gift')return source?.source;
  return null;
}
function seatBubbleText(e,hitSeat,loss){
  const tgt=hitSeat!=null?label(hitSeat):'';
  switch(e.mode){
    case 'nope':return s.pending?.negated?'否决！':'反否决！';
    case 'defuse':return '踩雷了！交泻火续命！';
    case 'out':return '炸飞出局 💥';
    case 'attack':return '连打 ×'+s.due+'！';
    case 'draw':return '摸了一张';
    case 'insert':return '藏好炸弹了';
    case 'gift':return '交出一张牌';
    case 'steal':return loss?'偷走你的「'+name(loss.type)+'」':tgt?'抢走 '+tgt+' 一张牌':'抢到一张！';
    case 'reclaim':return '弃牌堆捡漏！';
    case 'peek':return '偷看牌顶…';
    case 'reverse':return s.dir===1?'改为顺时针！':'改为逆时针！';
    case 'swap_tb':return s.deck.length<2?'牌序不变':'顶底对调！';
    case 'swap_hand':return '整手交换！';
    case 'catomic':return '炸弹全在顶上！';
    case 'shuffle':return '全部重洗！';
    case 'play':{
      const n=e.faces.length,t=e.faces.at(-1);
      if(n===2)return tgt?'对子抢 '+tgt+'！':'出对子！';
      if(n===3)return tgt?'三张要 '+tgt+' 的牌！':'出三张！';
      if(n===5)return '五种牌换弃牌！';
      if(t==='target'&&tgt)return '锁定 '+tgt+'！';
      if(t==='favor'&&tgt)return '向 '+tgt+' 索要！';
      if(t==='attack')return '攻击下家！';
      return name(t)+'！';
    }
    default:return '';
  }
}
// Keep the overlay outside #hand so layout, gestures and selection see only real slots.
let stolenGhost=null,ghostTimer=0;
function clearStolenGhost(){
  clearTimeout(ghostTimer);ghostTimer=0;
  stolenGhost?.remove();stolenGhost=null;
}
function showStolenGhost(slot,type,who){
  clearStolenGhost();
  const ghost=document.createElement('span');
  ghost.className='stolen-ghost';
  ghost.setAttribute('aria-hidden','true');
  ghost.style.setProperty('--slot',slot.offsetLeft+slot.offsetWidth/2+'px');
  ghost.innerHTML=img(C[type].art)+'<b>'+name(type)+'</b><em>已被 '+htmlLabel(who)+' 拿走</em>';
  $('scrollHand').appendChild(ghost);
  stolenGhost=ghost;
  ghostTimer=setTimeout(clearStolenGhost,8000);
}
// Legacy rooms can still show the existing text cue without a private face.
function stolenCard(e,source){
  if(e.mode!=='steal'||source?.target!==0||e.who===0)return;
  const cards=[...hand.children],ids=new Set(s.p[0].h.map(c=>c.id));
  const missing=cards.find(el=>el.dataset.id&&!ids.has(+el.dataset.id));
  const type=e.face??e.privateType??missing?.dataset.type;
  if(!Object.hasOwn(C,type)||(!e.face&&!e.privateType&&!e.text.includes('「'+name(type)+'」')))return;
  if(missing?.dataset.type===type&&(onlineMode?e.face:e.privateType))showStolenGhost(missing,type,e.who);
  if(reduced.matches)return {type};
  const positions=new Map(cards.map(el=>[el.dataset.id,rect(el).left]));
  const origin=rect(missing),rail=rect($('scrollHand'));
  return {type,positions,origin:origin&&origin.right>rail.left&&origin.left<rail.right?origin:null};
}
function recordSeatReaction(e,source){
  if(!e||e.who==null)return;
  const loss=stolenCard(e,source);
  const hitSeat=resolveTargetSeat(e,source);
  const pace=Math.max(.5,normalMotionPace(settings.speed));
  const isRoutine=e.mode==='draw'||e.mode==='insert';
  const ttl=Math.round((isRoutine?950:2200)/pace);
  const tNow=now();
  // Keep bubbles crisp and focused: clear stale routine draw bubbles on other seats.
  for(const [k,v] of seatBubbles){
    if(k!==e.who&&(v.mode==='draw'||v.mode==='insert'||v.until<=tNow))seatBubbles.delete(k);
  }
  if(e.who>0){
    const text=seatBubbleText(e,hitSeat,loss);
    if(text)seatBubbles.set(e.who,{text,mode:e.mode,until:tNow+ttl});
    if(e.mode!=='attack'&&e.mode!=='out')seatAnim.set(e.who,{cls:'seat-act',until:tNow+460});
  }
  if(hitSeat>0&&e.mode!=='attack'&&e.mode!=='play'){
    seatAnim.set(hitSeat,{cls:'seat-hit',until:tNow+520});
  }
  return loss;
}
function launchTargetArc(a,toIdx,mode){
  if(reduced.matches)return;
  const layer=$('motions');if(!layer?.appendChild)return;
  const b=seat(toIdx);
  if(!a?.width||!b?.width)return;
  const x1=a.left+a.width/2,y1=a.top+a.height/2;
  const x2=b.left+b.width/2,y2=b.top+b.height/2;
  const mx=(x1+x2)/2,my=Math.min(y1,y2)-Math.min(90,Math.max(36,Math.hypot(x2-x1,y2-y1)*.28));
  const bolt=mode==='attack',color=bolt?'#ffb341':'#ffd466';
  const dx=x2-x1,dy=y2-y1;
  const point=(t,side)=>[x1+dx*t-dy*side,y1+dy*t+dx*side].map(v=>v.toFixed(1)).join(',');
  const path=bolt?'L'+point(.58,.058)+' L'+point(.45,-.065)+' L':'Q'+mx.toFixed(1)+','+my.toFixed(1)+' ';
  const wrap=document.createElement('div');
  wrap.className='arc-fx';
  wrap.setAttribute('aria-hidden','true');
  wrap.innerHTML='<svg viewBox="0 0 '+window.innerWidth+' '+window.innerHeight+'" width="100%" height="100%">'+
    '<path class="arc-line" pathLength="1" d="M'+point(0,0)+' '+path+point(1,0)+'" stroke="'+color+'"/>'+
    '<circle class="arc-hit" cx="'+x2.toFixed(1)+'" cy="'+y2.toFixed(1)+'" r="22" stroke="'+color+'"/></svg>';
  layer.appendChild(wrap);
  if(bolt)fx.atContact(120,()=>{
    sound('attack');
    pulseClass(toIdx?$('seat'+toIdx):$('self'),'seat-hit',320);
  });
  setTimeout(()=>wrap.remove(),300);
}
const pulseTimers=new WeakMap();
function pulseClass(el,cls,ms){
  if(!el?.classList||reduced.matches)return;
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
  const timers=pulseTimers.get(el)||{};
  pulseTimers.set(el,timers);
  clearTimeout(timers[cls]);
  timers[cls]=setTimeout(()=>el.classList.remove(cls),ms);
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
  clearStolenGhost();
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
  if(onlineMode){
    liveDragOrigin=null;
    const sent=onlineApi.send({type:'act',action:kind,reactionId:kind==='react'?s.reactionId:undefined,ids:selected.slice(),target,wanted,stop,order,at,discardId,cardId:selected[0]});
    if(!sent){notice('连接中，请稍后再试');return 'busy'}
    clearStolenGhost();
    removeTarget();if(sheet.open&&['order','place','reclaim'].includes(modal))closeSheet();
    selected=[];fiveMode=false;reclaimId=null;protect(160);
    return null;
  }
  return commit(perform)?null:'unavailable';
}
function handOrigins(ids,dragOrigin){
  const rail=ids.length?rect($('scrollHand')):null;
  return ids.map((id,idx)=>{
    if(idx===0&&dragOrigin)return dragOrigin;
    const el=hand.querySelector('[data-id="'+id+'"]'),b=rect(el);
    if(!b)return;
    // Offscreen hand slots fall back to an ordinary seat-origin animation.
    // A real throw starts at the selected card's last visible pose.
    const inHand=!!(el?.offsetWidth&&rail&&b.left+b.width>rail.left+3&&b.left<rail.left+rail.width-3);
    return {left:b.left,top:b.top,width:b.width,height:b.height,faceWidth:el?.offsetWidth,
      faceTilt:Number.parseFloat(el?.style?.getPropertyValue?.('--tilt'))||0,inHand};
  });
}
function commit(fn,bot=false){
  if((!bot&&now()<lock)||(bot&&g.humanAction())||s.phase==='end')return false;
  const from=bot?[]:handOrigins(selected,liveDragOrigin);
  liveDragOrigin=null;
  const prev=s.serial,source=s.pending,oldHand=new Set(s.p[0].h.map(c=>c.id));
  gesture?.abort(false);
  if(!fn()){if(!bot)notice('此刻不能这样出牌');else schedule();return false}
  if(!bot)clearStolenGhost();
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
  const loss=changed&&recordSeatReaction(e,source);
  render(fresh);if(changed)effects(e,source,from,fresh,loss);if(refocus)focusDesk();

  if(s.phase==='end')after(790,finish);
  else if(!s.p[0].alive&&!shownOut)after(800,eliminated);
  else if(s.phase==='alter'&&!s.actor)order();
  else if(s.phase==='reclaim'&&g.humanAction())openReclaim();
  else if(changed&&e.mode==='peek'&&e.who===0)memory();
  else if(s.phase!=='defuse'||s.actor)schedule(changed);
  return true;
}
function open(which,title,html,keep=false){
  if(which==='menu')cancelAI();
  fx.clear('draw-reveal');viewChange++;cancelTimer();const y=paper.scrollTop;
  if(modal==='menu'&&which!=='menu'&&!paused)bgm?.resume();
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
  if(modal==='codexCard'&&!fromBack){showCodex(codexTab);return}
  closeSheet();spread=false;resumeTable();
}
const quips={
  bomb:'嘴上说不要，火都撩起来了。',
  defuse:'忍着点，我正攒最后一滴。',
  skip:'这轮先溜，雷留给有缘猫。',
  attack:'别客气，这两回合全算你的。',
  target:'别装无辜，说的就是你。',
  favor:'交一张出来，大家还是好猫。',
  shuffle:'算那么清楚干嘛？重洗！',
  future:'先瞄一眼，心里好有数。',
  alter:'命运这东西，手快就能改。',
  bottom:'上面太烫手，我从底下摸。',
  nope:'鱼可以留下，嘴拿开。',
  wild:'缺哪只猫？我都能顶上。',
  fish:'抬棺进场，凑对子就开抢。',
  leaf:'交租交租，凑齐两张动手。',
  soda:'断尾也能打，成对最解气。',
  ramen:'九条命不怕凑，三张直接点名。',
  moon:'吞月不声张，专门背地攒组合。',
  reverse:'风水轮流转，换边接着炸。',
  swap_tb:'顶底对调，刚才记住的全作废。',
  swap_hand:'你的好牌挺香，现在归我了。',
  catomic:'全桌炸弹上顶，刺激才刚开始。'
};
const CODEX_GROUPS=Object.freeze([
  {id:'all',label:'全部',types:keys},
  {id:'core',label:'生死核心',types:['bomb','defuse','nope']},
  {id:'attack',label:'攻防施压',types:['attack','target','catomic','skip','reverse']},
  {id:'control',label:'控牌变局',types:['future','alter','shuffle','bottom','swap_tb','favor','swap_hand']},
  {id:'cats',label:'夜市猫团',types:['wild','fish','leaf','soda','ramen','moon']}
]);
let codexTab='all';
function codexGroupOf(type){
  return CODEX_GROUPS.slice(1).find(x=>x.types.includes(type))?.label||'全部';
}
function codexCountText(type){
  const list=C[type].counts,lo=Math.min(...list),hi=Math.max(...list);
  const four=count(type,4);
  return '4 人局 ×'+four+' · 2–8 人局 '+(lo===hi?lo:lo+'–'+hi)+' 张';
}
function showCodex(tab=codexTab,keep=false){
  const group=CODEX_GROUPS.find(x=>x.id===tab)||CODEX_GROUPS[0];
  codexTab=group.id;
  const tabs=CODEX_GROUPS.map(x=>button('codexTab',x.label+' <small>'+x.types.length+'</small>','',
    'data-tab="'+x.id+'" aria-pressed="'+(x.id===group.id)+'"')).join('');
  const cards=group.types.map(t=>'<div class="codexTile">'+card(t,{act:'codexCard',label:'查看 '+name(t)+'，'+C[t].hint})+'<span class="codexCap">'+escapeText(C[t].hint)+'</span></div>').join('');
  open('codex','卡牌图鉴 · 全 '+keys.length+' 张手绘',
    '<p class="codexIntro">全部手绘原画直接开放浏览，点任意一张放大查看牌面、台词与用法。</p>'+
    '<div class="codexTabs" role="group" aria-label="卡牌分类">'+tabs+'</div>'+
    '<div class="codexGrid">'+cards+'</div>'+
    '<div class="actions stick">'+cta('close',presentation==='setup'?'返回主页':'回到牌桌','cool')+'</div>',keep);
}
function showCodexCard(type){
  if(!C[type])return;
  const group=CODEX_GROUPS.find(x=>x.id===codexTab)||CODEX_GROUPS[0];
  const list=group.types.includes(type)?group.types:keys;
  const idx=list.indexOf(type);
  const prev=list[(idx-1+list.length)%list.length],next=list[(idx+1)%list.length];
  const extra=type==='bomb'?'牌顶、牌底都有可能遇到。':type==='defuse'?'保留至少一张更安全。同名牌也能用来组对子。':
    type==='wild'||cats.includes(type)?'单只猫不能直接打出：两张同名随机抢牌，三张同名点名索取。':'同名的两张或三张还能打组合，不再执行原有效果。';
  open('codexCard',name(type),
    '<div class="codexDetail">'+
      '<div class="heroCard">'+card(type)+'</div>'+
      '<div class="codexMeta">'+
        '<div class="codexBadges"><span class="codexTag">'+codexGroupOf(type)+'</span><span class="codexCount">'+codexCountText(type)+'</span></div>'+
        '<p class="codexHeadline">'+escapeText(C[type].hint)+'</p>'+
        (quips[type]?'<p class="flavor">“'+escapeText(quips[type])+'”</p>':'')+
        '<p>'+C[type].note+'</p>'+
        '<p class="muted">'+extra+'</p>'+
      '</div>'+
    '</div>'+
    '<div class="actions stick codexNav">'+
      button('codexCard','‹ 上一张','cta ghost small','data-type="'+prev+'"')+
      button('codex','全部图鉴','cta cool small')+
      button('codexCard','下一张 ›','cta ghost small','data-type="'+next+'"')+
    '</div>');
}
function showLobbyGuide(){
  open('lobbyGuide','30 秒看懂炸弹猫',
    '<div class="guideSteps">'+
      '<div class="guideStep">'+img(2)+'<div><strong>1. 先出牌，再摸牌结束回合</strong><p>轮到你可以打任意张功能牌，也可以不出；最后点牌库摸牌结束回合，或用「跳过 / 攻击 / 反转」躲过摸牌。</p></div></div>'+
      '<div class="guideStep">'+img(0)+'<div><strong>2. 摸到炸弹，有泻火就能救命</strong><p>每人开局自带 1 张泻火。摸到炸弹自动耗泻火化解，并偷偷决定把炸弹藏回牌堆哪里坑别人；没泻火立刻出局。</p></div></div>'+
      '<div class="guideStep">'+img(12)+'<div><strong>3. 同名牌与五种不同牌组合</strong><p>两张同名随机偷对手一张；三张同名直接点名要牌（百搭猫可替普通猫）；五张不同牌可从弃牌堆捡回一张神牌。</p></div></div>'+
    '</div>'+
    '<div class="actions">'+cta('codex','浏览 21 张卡牌图鉴','cool')+cta('close','返回主页','ghost')+'</div>');
}
const inspector=$('cardInspector');
const desktopTable=()=>window.innerWidth>=900&&window.innerHeight>=600;
function closeInspector(){
  if(inspector.hidden)return;
  const focused=inspector.contains(document.activeElement);
  inspector.hidden=true;
  $('inspectorBody').innerHTML='';
  viewChange++;
  if(focused)putFocus($('hintline').querySelector('[data-act="inspect"]')||$('current'));
}
function previewBody(type,desktop=false){
  const extra=type==='bomb'?'牌顶、牌底都有可能遇到。':type==='defuse'?'保留至少一张更安全。同名牌也能用来组对子。':
    type==='wild'||cats.includes(type)?'对子随机拿一张，三张可以点名索取。':'同名的两张或三张还能打组合，不再执行原有效果。';
  const quip=quips[type]?'<p class="flavor">“'+quips[type]+'”</p>':'';
  const rules='<p>'+C[type].note+'</p><p class="muted">'+extra+'</p>';
  return '<div class="heroCard">'+card(type)+'</div>'+(desktop?rules+quip:quip+rules);
}
function showInspector(type){
  detailType=type;
  $('inspectorBody').innerHTML='<h2 id="inspectorTitle">'+name(type)+'</h2>'+previewBody(type,true);
  inspector.hidden=false;inspector.scrollTop=0;viewChange++;
}
function preview(type){
  if(!C[type])return;
  if(desktopTable()){
    if(sheet.open)dismiss();
    showInspector(type);return;
  }
  detailType=type;
  open('preview',name(type),previewBody(type)+'<div class="actions">'+cta('close',spread?'返回手牌':'知道了','cool')+'</div>');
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
  choosing=true;aim=choices.length===1?choices[0]:null;ask=null;nav.push();
  $('targetTrack').innerHTML=choices.map(i=>button('aim','<span>'+htmlLabel(i)+'</span>','','data-index="'+i+'" aria-pressed="'+(i===aim)+'" aria-label="选 '+htmlLabel(i)+'，'+s.p[i].h.length+' 张手牌"')).join('');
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
  open('wanted','向'+htmlLabel(aim)+'要哪张牌？','<p>指定牌名；对手没有就落空。选完还需确认出牌。</p><div class="askgrid">'+list+'</div><div class="actions">'+cta('close','返回牌桌','ghost')+'</div>');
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
    const q=s.pending,t=q.target!==null?'，目标是 '+htmlLabel(q.target):'';
    const title=q.negated?'反'+name('nope'):name('nope');
    open('reaction',title+'还是放行？','<p>'+htmlLabel(q.source)+'出了「'+q.title+'」'+t+'。</p><p>'+escapeText(actionEffect(s,q))+'。</p><p>'+(q.negated?'这次行动已被拦下。再用一张「'+name('nope')+'」就能恢复原效果。':'打出'+name('nope')+'可以拦下这次行动。放行则不消耗手牌。')+'</p><p class="muted">'+(onlineMode?'联机抢拍有倒计时，请在倒计时结束前回应。':'没有倒计时。其他对手仍可以回应。')+'</p><div class="actions">'+cta('close','返回选择','cool')+'</div>');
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
    const i=reorder.indexOf(c.id);
    const badge=i===-1?'':'<span class="orderBadge" aria-hidden="true">'+(i+1)+'</span>';
    return button('reorder',badge+card(c.type)+'<span class="orderMark">'+(i===-1?'点击排序':i===0?'① 牌顶':i===1?'② 第二':'③ 第三')+'</span>',i===-1?'':'sorted','data-id="'+c.id+'" aria-label="'+name(c.type)+(i===-1?'，点击排序':'，第 '+(i+1)+' 张')+'"');
  }).join('');
  open('order','重排牌顶','<p>照你想要的顺序依次点牌，先点的最先摸到。再点可撤销。</p><div class="look">'+options+
    '</div><div class="choiceButtons">'+button('resetOrder','重新选')+button('unchanged','保持原序')+'</div><div class="actions">'+cta('rearrange','确认顺序','',reorder.length!==top.length)+'</div>',keep);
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
function historyRowHtml(e){
  const isBomb=e.mode==='out'||e.mode==='defuse',isNope=e.mode==='nope';
  const badge=e.mode==='out'?'<em class="histTag histOut">💥 触雷出局</em>':
    e.mode==='defuse'?'<em class="histTag histDefuse">💣 踩雷 · 耗 1 张泻火</em>':
    isNope?'<em class="histTag histNope">✋ 否决</em>':'';
  const iconHtml=isBomb?avatar(e.who):(e.faces.length?img(C[e.faces.at(-1)].art):avatar(e.who));
  return '<div data-mode="'+e.mode+'" class="historyRow">'+iconHtml+badge+'<span>'+escapeText(e.text)+'</span><i>#'+e.turn+'</i></div>';
}
function history(){
  open('history','第 '+s.turn+' 回合 · '+g.alive()+' 人在场',stamps()+'<div class="muted">从最新到最早 · 摸到炸弹与否决已高亮标出。</div><br>'+s.log.map(historyRowHtml).join(''));
}
function rematchButton(){
  return onlineMode&&!onlineRoom?.isHost?cta('wait','等待房主','ghost',true):cta('again','再来一局');
}
async function showAITrace(){
  if(s?.phase!=='end'||modal!=='finish')return;
  const table=s,view=viewChange;
  let steps=s.aiTrace;
  if(!onlineMode&&hasAITrace&&!steps){
    try{
      const res=await fetch('/api/ai-trace?roundId='+encodeURIComponent(aiRound),{
        headers:{'X-Final-Seats':[...s.dead,s.winner].join('')},cache:'no-store'});
      if(res.ok)steps=table.aiTrace=(await res.json()).aiTrace;
    }catch{/* Local proxy unavailable or expired. */}
  }
  if(s!==table||view!==viewChange||modal!=='finish')return;
  if(!steps?.length){notice('这局复盘已过期或暂时不可用');return}
  const phases={turn:'出牌',defuse:'藏雷',reaction:'拦截',emote_reply:'接话'};
  const lines=steps.map(({seatName,personaTitle,phase,thought,decision,quip,ms},i)=>
    '<li><strong>'+ (i+1)+' · '+escapeText(seatName)+' · '+escapeText(personaTitle)+'</strong>'+
    '<small>'+escapeText(phases[phase]||'行动')+' · 耗时 '+escapeText(ms)+' ms</small>'+
    '<p>🧠 内心盘算 · '+escapeText(thought||'没留下盘算')+'</p><p>🃏 决策 · '+escapeText(decision)+
    '</p><p>💬 气泡 · '+escapeText(quip||'没吭声')+'</p></li>').join('');
  open('aiTrace','偷看 AI 心路复盘','<ol class="aiTimeline">'+lines+'</ol><div class="actions">'+cta('finish','返回结算','cool')+'</div>');
}
function finish(){
  if(s.phase!=='end')return;
  finishOffered=true;const win=s.winner===0;
  if(win&&modal!=='aiTrace'){sound('win');voice?.play('win',voiceSpeed())}
  open('finish',win?'今晚你守住了夜市！':'本局结束','<div class="results">'+img(win?18:19)+'<div><strong>'+htmlLabel(s.winner)+'获胜</strong>'+s.n+' 人局 · '+s.turn+' 回合<br>你排第 '+(win?1:s.n-s.dead.indexOf(0))+' 名</div></div>'+
    awards()+stamps()+((onlineMode?s.aiTrace?.length:hasAITrace)?'<div class="actions">'+cta('aiTrace','偷看 AI 心路复盘','cool')+'</div>':'')+'<div class="actions">'+(onlineMode?(onlineRoom.isHost?cta('backToLounge','返回房间','ghost'):cta('close','返回牌桌','ghost')):cta('seat','换人数','ghost'))+rematchButton()+'</div><p class="captionText">'+button('history','查看本局牌谱')+'</p>');
}
function eliminated(){
  if(s.phase==='end'||s.p[0].alive)return;shownOut=true;
  open('eliminated','引线烧到头了！','<div class="results">'+img(19)+'<div><strong>你的泻火用完了</strong>还有 '+g.alive()+' 位对手在场。'+(onlineMode?'可以继续观战。':'可以继续看，也可以直接开新局。')+'</div></div>'+
    '<div class="actions">'+cta('close','继续观战','ghost')+(onlineMode?'':cta('again','再来一局'))+'</div>');
}
function rules(){
  const n=s.n,each=s.openingHand||STARTING;
  open('rules','炸弹猫怎么玩？',
    '<div class="results">'+img(0)+'<div><strong>别摸到炸弹！</strong>有泻火就能化险为夷，没泻火就出局。坚持到最后的猫获胜。</div></div>'+
    '<h3>轮到你，先出牌，再摸牌</h3><p>点牌抬起，点「出牌」确认。再点同一张可以收回，点「取消」全部放下。需要目标时，先选对手再确认，选人时点「返回选牌」可保留已选手牌。可以连续出牌，也可以一张都不出。点「摸牌」结束一个回合。跳过可以免摸一次。</p><p><b>'+name('attack')+'</b>让下家连打两回合，<b>'+name('target')+'</b>让你选的对手连打两回合，自己都不用摸牌。<b>'+name('bottom')+'</b>从牌库最底摸一张并结束当前回合。</p>'+
    '<p>点选后桌上出现手牌预览，预览不等于已出牌。点预览、放大镜或长按手牌能看大图和用法。手牌一排放得下时，可横滑同名牌连选；上滑抬起、下滑收回。牌多时左右滑动改为翻看，也可点「展开」。点右上角时钟看牌谱。右上角「菜单」可调音效和 0.5×、1×、2×、4× 电脑速度（默认 1×），也可选「换人数」换桌。</p>'+
    '<h3>同名牌，不只普通猫能组合</h3><p>只选一张行动牌，就用它自己的技能。选同名两张或三张，改用组合效果，不叠加原技能。</p><p><b>两张同名：</b>选一位对手随机拿走一张。<br><b>三张同名：</b>点名索取一种牌，猜错就落空。<br>先后点选手里的同名牌即可。百搭猫只代替普通猫，不能代替功能牌。</p>'+
    (s.fiveEnabled?'<h3>五种牌</h3><p>选五张不同牌名，可以混合技能牌和普通猫。百搭猫按自己的牌名算，不能顶替其他名字。确认出牌并通过否决后，从公开弃牌堆取回一张。泻火可取，炸弹和本次付出的五张不可取；没有可取牌就不能打。</p>':'')+
    '<h3>'+name('nope')+'与叠加攻击</h3><p>行动牌或组合生效前都能拦截。为方便单机操作，从出牌者的下家起依次询问持有'+name('nope')+'的人。再打一张'+name('nope')+'可抵消上一张'+name('nope')+'。单机回应没有倒计时，联机抢拍有倒计时。正常摸牌、炸弹和泻火不能拦。</p>'+
    '<p>被攻击后还欠 2 回合，打出「'+name('attack')+'」就把 4 回合转给下家；若已经完成 1 回合，转给下家的是 3 回合。跳过或泻火只结清一次。</p>'+
    '<h3>本桌 '+n+' 人</h3><p>每人先拿 1 张泻火，再领 '+(each-1)+' 张。剩下的牌和 '+(n-1)+' 张炸弹洗成牌库。按座位轮换，反转会改变方向。</p>'+
    '<p class="muted">本作支持 2 至 8 人。本局共 '+s.total+' 张牌，含 '+(n-1)+' 张炸弹。浏览器允许时，本标签页刷新可续局或重看结算。确认开新桌才会覆盖旧局。</p>'+
    stamps()+'<p class="muted">泻火、成功反制、用组合拿牌或赢到最后，都能点亮对应印章。集章不影响胜负。</p>'+
    '<h3>牌面图鉴 · 本局用量</h3>'+keys.map(k=>'<div class="ruleitem"><div>'+card(k)+'</div><div><h3>'+name(k)+' <small>×'+count(k,n,s.legacyDeck)+'</small></h3><p>'+C[k].note+'</p></div></div>').join('')+
    '<footer>炸弹猫｜原创角色与手绘插画。抽牌避险机制参考 <a href="'+ruleRef+'" target="_blank" rel="noopener noreferrer">Party Pack 规则说明</a>。非官方作品。</footer><div class="actions">'+cta('close','回到牌桌','cool')+'</div>');
}
function act(el){
  const a=el.dataset.act,d=el.dataset;
  if(el.isConnected===false||el.disabled||!a||sheet.open&&!sheet.contains(el))return;
  if(onlineMode&&rtc){
    if(a==='mic')return call.joined?micMenu($('micMenu').hidden):rtc.join();
    if(a==='roomMic')return call.joined?rtc.toggleMute():rtc.join();
    if(a==='micMute'){rtc.toggleMute();micMenu(false);return}
    if(a==='micExit')return rtc.leave();
    if(a==='peerMute')return rtc.setPeerMuted(+d.seat,!call.silenced.has(+d.seat));
  }
  if(presentation==='setup'){
    if(a==='lantern'){
      unlock();sound('tap');
      if(!reduced.matches){
        el.innerHTML='<i></i>'.repeat(6);
        pulseClass(el,'glowing',650);
      }
    }
    else if(a==='codex'){unlock();sound('tap');showCodex(codexTab)}
    else if(a==='codexTab'){unlock();sound('tap');showCodex(d.tab,true)}
    else if(a==='codexCard'){unlock();sound('tap');showCodexCard(d.type)}
    else if(a==='lobbyGuide'){unlock();sound('tap');showLobbyGuide()}
    else if(a==='close'){dismiss()}
    else if(a==='toggleAI'&&available&&(el===$('soloAI')||onlineRoom?.isHost&&onlineRoom.fillBots))toggleAI();
    else if(a==='lobbySeat'&&+d.num>=2&&+d.num<=8)lobby(+d.num,true);
    else if(a==='begin'||a==='modeSolo'){
      leaveOnlineRoom();setLobbyMode('solo');
      if(a==='begin'){unlock();start(stagedSeats)}
    }
    else if(a==='modeOnline')setLobbyMode('online');
    else if(a==='createRoom'){unlock();createOnlineRoom()}
    else if(a==='joinRoom'){unlock();joinOnlineRoom($('codeInput')?.value)}
    else if(a==='copyInvite')copyInviteLink();
    else if(a==='leaveRoom')leaveOnlineRoom();
    else if(a==='roomSeats'&&+d.num>=2&&+d.num<=8)onlineApi?.send({type:'configure',maxSeats:+d.num});
    else if(a==='startRoom'){unlock();onlineApi?.send(onlineRoom?.fillBots&&aiEnabled()?{type:'start',aiModel}:{type:'start'})}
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
    case 'toggleAI':
      if(modal!=='menu'||!available||(onlineMode&&!onlineRoom?.isHost))break;
      toggleAI();
      cancelAI();speak(0);syncRoomAI();showMenu(true);break;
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
    case 'closeInspector':closeInspector();break;
    case 'preview':preview(d.type);break;
    case 'inspect':if(pickCards().length)preview(pickCards()[0].type);break;
    case 'spread':showSpread();break;
    case 'seat':if(onlineMode)copyInviteLink();else if(s.phase!=='reclaim')showSeats();break;
    case 'copyInvite':copyInviteLink();break;
    case 'toggleTakeover':{
      const seat=Number(d.index),p=s.p[seat];
      if(onlineMode&&onlineRoom?.isHost&&s.phase!=='end'&&seat>0&&p?.kind==='human'&&(!p.connected||p.takeover)){
        if(onlineApi.send({type:'toggleTakeover',seat}))closeSheet();else notice('连接中，请稍后再试');
      }
      break;
    }
    case 'backToLounge':if(onlineMode&&onlineRoom?.isHost&&s.phase==='end'){closeSheet();onlineApi?.send({type:'backToLobby'})}break;
    case 'leaveRoom':leaveOnlineRoom();break;
    case 'home':if(onlineMode)leaveOnlineRoom();else if(s.phase!=='reclaim'){cancelTimer();gesture?.abort(false);removeTarget();closeSheet();fx.clear();mixer.silence();lobby(s?.n||stagedSeats)}break;
    case 'number':showSeats(+d.num,true);break;
    case 'restart':if(modal==='seat')start(stagedSeats);break;
    case 'again':if(onlineMode){if(s.phase==='end'&&onlineRoom?.isHost)onlineApi?.send(aiEnabled()?{type:'start',aiModel}:{type:'start'});else notice('请等待房主点击再来一局')}else if(s.phase==='end'||!s.p[0].alive)start(s.n);break;
    case 'suggest':hint();break;
    case 'fiveMode':enterFive();break;
    case 'reclaim':openReclaim();break;
    case 'reclaimPick':if(modal==='reclaim'&&discardChoices().some(c=>c.id===+d.id)){reclaimId=+d.id;openReclaim(true);if(byKeys)putFocus(paper.querySelector('[data-act="reclaimConfirm"]'))}break;
    case 'reclaimConfirm':if(modal==='reclaim')submit('reclaim',{discardId:reclaimId});break;
    case 'clear':clearSelection();break;
    case 'codex':showCodex(codexTab);break;
    case 'codexTab':showCodex(d.tab,true);break;
    case 'codexCard':showCodexCard(d.type);break;
    case 'rules':rules();break;
    case 'history':history();break;
    case 'aiTrace':showAITrace();break;
    case 'finish':finish();break;
    case 'speed':setPace(nextPace(settings.speed));break;
    case 'speedChoose':if(modal==='menu')setPace(Number(d.speed));break;
    case 'faces':toggleFaces($('faces').hidden);break;
    case 'emote':sendFace(d.face);break;
    case 'voice':voice?.toggle();showMenu(true);break;
    case 'bgm':bgm?.toggle();showMenu(true);break;
    case 'sound':settings.sound=!settings.sound;storage.write('sound',settings.sound);controls();if(!settings.sound)mixer.silence();else{unlock();sound('tap')}notice(settings.sound?'已开启音效':'已关闭音效');break;
    case 'close':dismiss();break;
  }
}
let dragState=null,liveDragOrigin=null;
function dragUnplayableReason(cards){
  if(!cards.length)return '';
  if(cards.length===1){
    const t=cards[0].type;
    if(cats.includes(t))return '普通猫不能单出 · 再选同名猫凑对子';
    if(t==='wild')return '百搭猫不能单出 · 配普通猫凑对子';
    if(t==='defuse')return '泻火遇险自动用 · 不用主动出';
    if(t==='nope')return '别人出牌时才能拦截';
  }
  const k=classify(cards);
  if(k&&needsTarget(k)&&!g.targets(k).length)return '对手已没牌 · 换一张或直接摸牌';
  return '当前组合还不能出';
}
function clearDragClasses(){
  $('venue')?.classList?.remove('is-dragging');
  const arena=$('arena');
  arena?.classList?.remove('drag-armed','drag-hot','drag-invalid');
  hand.querySelectorAll('.drag-origin').forEach(el=>el.classList.remove('drag-origin'));
  document.querySelectorAll('.opponent.target-lockable,.opponent.target-locked').forEach(el=>{
    el.classList.remove('target-lockable','target-locked');
  });
}
function updateAimLine(d,x1,y1,x2,y2,locked){
  if(!d.aimSvg)return;
  const mx=(x1+x2)/2,my=Math.min(y1,y2)-44;
  const color=locked?'#ff7847':'#ffd978';
  d.aimSvg.innerHTML='<svg viewBox="0 0 '+window.innerWidth+' '+window.innerHeight+'" width="100%" height="100%">'+
    '<path class="aim-path'+(locked?' locked':'')+'" d="M'+x1.toFixed(1)+','+y1.toFixed(1)+' Q'+mx.toFixed(1)+','+my.toFixed(1)+' '+x2.toFixed(1)+','+y2.toFixed(1)+'" stroke="'+color+'"/>'+
    '<circle cx="'+x2.toFixed(1)+'" cy="'+y2.toFixed(1)+'" r="'+(locked?11:7)+'" fill="'+color+'" opacity=".9"/></svg>';
}
function portraitTarget(seats,cx,cy){
  const hits=[];
  for(const seat of seats){
    const r=rect($('seat'+seat)?.querySelector('.portrait'));
    if(!r?.width||!r.height)continue;
    const x=r.left+r.width/2,y=r.top+r.height/2;
    const dx=Math.abs(cx-x)-r.width/2,dy=Math.abs(cy-y)-r.height/2;
    if(dx>16||dy>18)continue;
    hits.push({seat,x,y,inside:dx<=0&&dy<=0,distance:Math.hypot(cx-x,cy-y)});
  }
  hits.sort((a,b)=>b.inside-a.inside||a.distance-b.distance);
  const [first,second]=hits;
  // A clear hit outranks padding. In a crowded gap, ask instead of guessing.
  if(second&&first.inside===second.inside&&s.n===8&&window.innerWidth<=540&&
     second.distance-first.distance<8)return null;
  return first||null;
}
const dragController={
  start(id,targetEl){
    if(choosing||fiveMode||!g||!(myTurn()||s.phase==='favor'&&g.humanAction()))return false;
    const layer=$('motions');if(!layer?.appendChild)return false;
    const originRect=rect(targetEl);if(!originRect?.width||!originRect?.height)return false;
    const ids=s.phase==='turn'&&selected.includes(id)&&selected.length>1?selected.slice():[id];
    const cards=ids.map(k=>s.p[0].h.find(c=>c.id===k)).filter(Boolean);
    if(!cards.length)return false;
    const isFavor=s.phase==='favor';
    const key=isFavor?'favor_give':classify(cards);
    const playable=isFavor?cards.length===1:canUse(key);
    const targetable=!isFavor&&playable&&needsTarget(key);
    const validTargets=targetable?g.targets(key):[];
    const dropText=isFavor?'松手交给 '+label(s.pending.source):
      targetable?'拖到对手头像锁定 · 或松手选目标':
      playable?'松手打出 · '+name(key):dragUnplayableReason(cards);
    const proxy=document.createElement('div');
    proxy.className='drag-proxy'+(playable?'':' drag-proxy-invalid');
    proxy.setAttribute('aria-hidden','true');
    proxy.style.width=originRect.width+'px';
    proxy.style.height=originRect.height+'px';
    proxy.style.transform='translate3d('+originRect.left.toFixed(1)+'px,'+originRect.top.toFixed(1)+'px,0) scale(1.06)';
    proxy.innerHTML=card(cards[0].type)+(ids.length>1?'<span class="drag-stack-badge">×'+ids.length+'</span>':'');
    layer.appendChild(proxy);
    markFaceArt(proxy.querySelector?.('img.cardArt'));
    let aimSvg=null;
    if(targetable){
      aimSvg=document.createElement('div');
      aimSvg.className='aim-overlay';
      aimSvg.setAttribute('aria-hidden','true');
      layer.appendChild(aimSvg);
      validTargets.forEach(i=>$('seat'+i)?.classList?.add('target-lockable'));
    }
    ids.forEach(k=>hand.querySelector('[data-id="'+k+'"]')?.classList.add('drag-origin'));
    const cueSpan=$('dropCue')?.querySelector('span');
    if(cueSpan)cueSpan.textContent=dropText;
    $('venue')?.classList?.add('is-dragging');
    $('arena')?.classList?.add(playable?'drag-armed':'drag-invalid');
    sound('lift');
    dragState={id,ids,cards,key,playable,targetable,validTargets,dropText,proxy,aimSvg,
      originEl:targetEl,originRect,arenaRect:rect($('arena')),hot:false,lockedSeat:null,lastTilt:0,dx:0,dy:0};
    return true;
  },
  move(cx,cy,dx,dy,vx){
    const d=dragState;if(!d)return;
    const effY=!d.playable&&dy<-72?-72+(dy+72)*.35:dy;
    const tilt=reduced.matches?0:Math.max(-14,Math.min(14,vx*.45));
    const lift=Math.min(1,Math.max(0,-effY/110));
    const scale=1.06+lift*.08;
    const px=d.originRect.left+dx,py=d.originRect.top+effY;
    d.proxy.style.setProperty('--lift',lift.toFixed(2));
    d.proxy.style.transform='translate3d('+px.toFixed(1)+'px,'+py.toFixed(1)+'px,0) rotate('+tilt.toFixed(2)+'deg) scale('+scale.toFixed(3)+')';
    d.dx=dx;d.dy=effY;d.lastTilt=tilt;
    let locked=null,lockPt=null;
    if(d.targetable){
      lockPt=portraitTarget(d.validTargets,cx,cy);
      locked=lockPt?.seat??null;
      if(locked!==d.lockedSeat){
        if(d.lockedSeat!=null)$('seat'+d.lockedSeat)?.classList?.remove('target-locked');
        d.lockedSeat=locked;
        if(locked!=null){
          $('seat'+locked)?.classList?.add('target-locked');
          sound('tap');
        }
        const cueSpan=$('dropCue')?.querySelector('span');
        if(cueSpan)cueSpan.textContent=locked!=null?'松手锁定 · '+label(locked)+'（'+name(d.key)+'）':d.dropText;
      }
      updateAimLine(d,px+d.originRect.width/2,py+14,lockPt?lockPt.x:cx,lockPt?lockPt.y:cy,locked!=null);
    }
    const hot=locked!=null||(d.arenaRect&&cy<d.arenaRect.bottom-10)||dy<-78;
    if(hot!==d.hot){
      d.hot=hot;
      if(d.playable){
        $('arena')?.classList?.toggle('drag-hot',hot);
        d.proxy.classList.toggle('drag-proxy-hot',hot);
        if(hot&&locked==null)sound('tap');
      }
    }
  },
  end(cx,cy,dx,dy){
    const d=dragState;if(!d)return;
    if(d.targetable){
      d.lockedSeat=portraitTarget(g.targets(d.key),cx,cy)?.seat??null;
      d.hot=d.lockedSeat!=null||(d.arenaRect&&cy<d.arenaRect.bottom-10)||dy<-78;
    }
    dragState=null;clearDragClasses();
    d.aimSvg?.remove();
    if(d.hot&&d.playable){
      const b=rect(d.proxy);
      liveDragOrigin=b?{left:b.left,top:b.top,width:b.width,height:b.height,
        faceWidth:d.originRect.width,faceTilt:d.lastTilt,inHand:true}:null;
      d.proxy.remove();
      selected=d.ids.slice();
      if(s.phase==='favor'){
        submit('give');
      }else if(d.targetable&&d.lockedSeat!=null){
        if(d.key==='triple'){
          liveDragOrigin=null;updateChosen();beginTarget();targetPress(d.lockedSeat);wanted();
        }else{
          submit('play',{target:d.lockedSeat});
        }
      }else if(needsTarget(d.key)){
        liveDragOrigin=null;updateChosen();beginTarget();sound('tap');
      }else{
        submit('play');
      }
      return;
    }
    const targetRect=d.originEl?.isConnected?rect(d.originEl):d.originRect;
    const finishReturn=()=>{
      d.proxy.remove();
      if(d.originEl?.isConnected){
        pulseClass(d.originEl,d.hot&&!d.playable?'reject-shake':'snap-bounce',320);
      }
    };
    if(!reduced.matches&&targetRect){
      d.proxy.classList.add('snap-returning');
      d.proxy.style.transform='translate3d('+targetRect.left.toFixed(1)+'px,'+targetRect.top.toFixed(1)+'px,0) rotate(0deg) scale(1)';
      d.proxy.style.opacity='.7';
      setTimeout(finishReturn,160);
    }else finishReturn();
    sound('snap');
    if(d.hot&&!d.playable){
      if(!selected.includes(d.id))setPicked([d.id]);
      notice(d.dropText);
    }else if(dy<-24&&!d.hot){
      setPicked(MiaoHand.toggle(sorted(),selected,d.id,s.phase==='favor',true));
    }
  },
  cancel(){
    if(!dragState)return;
    dragState.proxy?.remove();
    dragState.aimSvg?.remove();
    dragState=null;
    clearDragClasses();
  }
};
gesture=MiaoHand.bind(hand,{
  blocked:()=>!g||!!intro||sheet.open||paused||now()<lock,
  canSelect:()=>!fiveMode&&!choosing&&(myTurn()||s.phase==='favor'&&g.humanAction()),
  overflow:()=>$('scrollHand').classList.contains('overflowing'),
  oneOnly:()=>s.phase==='favor',cards:sorted,selection:()=>selected,
  select:setPicked,stillTurning,preview:handDetail,drag:dragController
});
hand.addEventListener('pointerover',ev=>{
  if(ev.pointerType&&ev.pointerType!=='mouse')return;
  const el=ev.target?.closest?.('[data-act="pick"]');
  const idx=el?[...hand.children].indexOf(el):-1;
  if(idx!==hoverHandIdx){hoverHandIdx=idx;applyHandPush()}
});
hand.addEventListener('pointerleave',()=>{
  if(hoverHandIdx!==-1){hoverHandIdx=-1;applyHandPush()}
});
// Pull downward from the draw pile to draw a card tangibly (tap still draws too).
(() => {
  const stockEl=$('stock');if(!stockEl?.addEventListener)return;
  let pull=null;
  stockEl.addEventListener('pointerdown',ev=>{
    if(!ev.isPrimary||ev.button!==0||!myTurn()||choosing||locked()||sheet.open)return;
    pull={pid:ev.pointerId,y:ev.clientY,moved:false,round:roundNumber};
  });
  document.addEventListener('pointermove',ev=>{
    if(!pull||ev.pointerId!==pull.pid)return;
    const dy=ev.clientY-pull.y;
    if(dy>14){
      pull.moved=true;
      stockEl.style.transform='translateY('+Math.min(18,dy*.35).toFixed(1)+'px) rotate(-3.5deg) scale(1.03)';
    }
  });
  const endPull=(ev,commitDraw)=>{
    if(!pull||ev&&ev.pointerId!==pull.pid)return;
    const didMove=pull.moved&&pull.round===roundNumber;
    const dy=ev?ev.clientY-pull.y:0;
    pull=null;
    stockEl.style.transform='';
    if(commitDraw&&didMove&&dy>34&&myTurn()&&!choosing&&!locked())submit('draw');
  };
  document.addEventListener('pointerup',ev=>endPull(ev,true));
  document.addEventListener('pointercancel',ev=>endPull(ev,false));
})();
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
  if(rtc&&!$('micMenu').hidden&&!ev.target.closest('#micBtn,#micMenu'))micMenu(false);
  if(!$('faces').hidden&&!ev.target.closest('#faceBtn')&&!ev.target.closest('#faces'))toggleFaces(false);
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
paper.addEventListener('input',ev=>{
  const input=ev.target;
  if(input.id==='depth')showDepth(+input.value);
  const track=({sound:mixer,voice,bgm})[input.dataset?.track];
  if(!track)return;
  track.setVolume(Number(input.value)/100);
  input.setAttribute('aria-valuetext',input.value+'%');
  if(input.nextElementSibling)input.nextElementSibling.textContent=input.value+'%';
});
sheet.addEventListener('cancel',e=>{e.preventDefault();dismiss()});
document.addEventListener('keydown',e=>{
  byKeys=true;
  if(e.key==='Enter'||e.key===' '){
    const button=e.target?.closest?.('[data-act]');
    if(button&&(e.repeat||button.dataset.act==='pick'&&stillTurning(+button.dataset.id))){e.preventDefault();return}
  }
  if(sheet.open||!s)return;
  if(e.key==='Escape'&&rtc&&!$('micMenu').hidden){micMenu(false);$('micBtn').focus();return}
  if(e.key==='Escape'&&!$('faces').hidden){toggleFaces(false);$('faceBtn').focus();return}
  if(e.key==='Escape'&&!inspector.hidden){closeInspector();return}
  if(e.key==='Escape'&&choosing){cancelTarget();return}
  if(e.key==='Escape'&&(selected.length||fiveMode))clearSelection();
});
document.addEventListener('visibilitychange',()=>document.hidden?suspend():resume());
window.addEventListener('pagehide',suspend);
window.addEventListener('pageshow',resume);
const saved=storage.read('seats',4);
const params=typeof URLSearchParams!=='undefined'?new URLSearchParams(globalThis.location?.search||''):null;
const roomParam=(params?.get('room')||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6);
paintAISwitches();
checkBrain();
const restored=roomParam||params?.has('home')?null:readSession();
if(restored)start(restored.s.n,restored);
else{
  lobby(Number.isInteger(saved)&&saved>=2&&saved<=8?saved:4);
  if(roomParam){
    setLobbyMode('online');
    if($('codeInput'))$('codeInput').value=roomParam;
    let hasTok=false;
    try{hasTok=!!sessionStorage.getItem('bombcat.room.token:'+roomParam)}catch{}
    if(hasTok)joinOnlineRoom(roomParam);
    else setOnlineStatus('已填入房号 '+roomParam+' · 输入昵称后点「加入房间」即可入座');
  }
}
$('fillBotsChk')?.addEventListener?.('change',ev=>{
  if(onlineRoom?.isHost)onlineApi?.send({type:'configure',fillBots:!!ev.target.checked});
});
$('lobby')?.addEventListener?.('pointerover',ev=>{
  const tile=ev.target?.closest?.('.fanTile[data-quip]');
  const q=$('lobbyQuip');
  if(tile&&q)q.textContent='“'+tile.dataset.quip+'。”';
});
$('lobby')?.addEventListener?.('click',ev=>{
  const tile=ev.target?.closest?.('.fanTile[data-quip]');
  const q=$('lobbyQuip');
  if(tile&&q)q.textContent='“'+tile.dataset.quip+'。”';
});
$('targetTrack').addEventListener('scroll',updateArrow,{passive:true});
// A rotation moves just the target rail. No new deal, no controller reset,
// no detached duplicate targets. Settle old screen-space flights, preserving
// the selected cards, current actor, open dialog and pending response.
let previousSize=null;
function showTurnHint(){
  const hint=$('rotateTip'),caption=$('venueTitle');
  if(!hint||!caption)return;
  hint.hidden=true;caption.hidden=false;
}
function dismissTurnHint(){
  skipTip=true;storage.write('rotateTip',true);showTurnHint();
}
function fitTable(){
  if(!desktopTable())closeInspector();
  const wide=wideView(),w=window.innerWidth,h=window.innerHeight;
  const rotated=!!previousSize&&previousSize.wide!==wide;
  const changed=!!previousSize&&(rotated||Math.abs(previousSize.w-w)>3||Math.abs(previousSize.h-h)>60);
  if(changed){
    discardPress();gesture?.abort();fx.clear();clearFlash('chain');mixer.silence();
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
window.addEventListener('resize',placeSpeech,{passive:true});
window.addEventListener('resize',fitTable,{passive:true});
if(typeof ResizeObserver!=='undefined')new ResizeObserver(fitTable).observe($('scrollHand'));
fitTable();
// This is an allowlist, not a copy of game state with a few keys removed.
// Slots are positions on the current screen, never physical card IDs. Fresh
// observations cannot identify the seed, a hand beyond our own or the deck.
function playerView(){
  if(!g||intro){
    const board={players:intro?s.n:stagedSeats,turn:intro?1:0,phase:intro?'dealing':'setup',dialog:intro?null:(modal||null),
      blocked:intro?'dealing':document.hidden?'hidden':'setup',actorSeat:null,humanSeat:1,alive:true,
      hand:intro?sorted().slice(0,intro.counts[0]).map((c,i)=>({slot:'h'+(i+1),name:name(c.type),effect:C[c.type].note,selected:false})):[],
      opponents:intro?s.p.slice(1).map((p,i)=>({seat:i+2,name:p.name,alive:true,count:intro.counts[i+1]})):[],
      remaining:intro?intro.total-intro.sent:null,message:intro?'正在按座位发牌':'选人数后开始发牌',
      recent:[],lastPlay:null,selected:[],selection:null,targets:[],actions:!onlineMode&&!g&&!document.hidden&&!heldPress?['miao_restart']:[],panels:[]};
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
      if(!inspector.hidden)panels.push('close');
      if(cards.length)panels.push('detail');
      if(choosing)panels.push('cancelTarget');
      if(myTurn()&&!choosing&&!selected.length&&mine.known.length)panels.push('memory');
      if(human&&s.phase==='alter')panels.push('order');
      if(human&&s.phase==='defuse')panels.push('placement');
      if(human&&s.phase==='reclaim')panels.push('reclaim');
    }
    if(panels.length)actions.push('miao_panel');
    if(!onlineMode&&ready&&s.phase!=='reclaim'&&(onTable||['finish','eliminated','seat','menu'].includes(modal)))actions.push('miao_restart');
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
  if((modal==='preview'||!inspector.hidden)&&C[detailType])board.detail={name:name(detailType),effect:C[detailType].note};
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
      else if(op==='close')sheet.open?dismiss():closeInspector();
      else if(op==='cancelTarget')cancelTarget();
      else if(op==='placement')place(Math.floor(s.deck.length/2));
      else if(op==='order')order();
      else if(op==='memory')memory();
      else if(op==='reclaim')openReclaim();
      return null;
    }
    case 'miao_restart':
      if(onlineMode||input.confirm!==true||!Number.isInteger(input.players)||input.players<2||input.players>8)return 'invalid';
      if(!g)onlineApi?.disconnect?.();
      start(input.players);return null;
    default:return 'invalid';
  }
}
if(globalThis.MiaoExperience){
  MiaoExperience.mount({doc:document,host:window,view:playerView,dispatch:playerMove});
}
})();
