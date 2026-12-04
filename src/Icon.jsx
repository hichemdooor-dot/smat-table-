import React from 'react'

const paths = {
  dashboard:['M3 3h8v8H3z','M13 3h8v5h-8z','M13 10h8v11h-8z','M3 13h8v8H3z'],
  chart:['M3 3v18h18','M8 16v-5','M13 16V6','M18 16v-8'],
  calendar:['M8 2v4','M16 2v4','M3 10h18','M5 4h14a2 2 0 0 1 2 2v14H3V6a2 2 0 0 1 2-2z'],
  coins:['M12 8c4.4 0 8-1.3 8-3s-3.6-3-8-3-8 1.3-8 3 3.6 3 8 3z','M4 5v5c0 1.7 3.6 3 8 3','M20 5v5c0 1.7-3.6 3-8 3','M4 10v5c0 1.7 3.6 3 8 3','M20 10v5c0 1.7-3.6 3-8 3','M4 15v4c0 1.7 3.6 3 8 3s8-1.3 8-3v-4'],
  coffee:['M4 8h14v8a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z','M18 10h2a2 2 0 1 1 0 4h-2','M7 3v2','M11 3v2','M15 3v2'],
  tables:['M3 5h18v14H3z','M3 10h18','M9 10v9','M15 10v9'],
  menu:['M4 6h16','M4 12h16','M4 18h16'],
  users:['M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2','M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8','M20 21v-2a4 4 0 0 0-3-3.87','M16 3.13a4 4 0 0 1 0 7.75'],
  settings:['M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z','M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-1.7 2.94-.08-.02a1.7 1.7 0 0 0-1.75.54l-.05.07h-3.4l-.05-.07a1.7 1.7 0 0 0-1.75-.54l-.08.02-1.7-2.94.06-.06A1.7 1.7 0 0 0 9.6 15l-.08-.04v-3.4l.08-.04a1.7 1.7 0 0 0-.34-1.88l-.06-.06 1.7-2.94.08.02a1.7 1.7 0 0 0 1.75-.54l.05-.07h3.4l.05.07a1.7 1.7 0 0 0 1.75.54l.08-.02 1.7 2.94-.06.06A1.7 1.7 0 0 0 19.6 11l.08.04v3.4z'],
  logout:['M10 17l5-5-5-5','M15 12H3','M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6'],
  close:['M18 6 6 18','m6 6 12 12'],
  refresh:['M20 7v5h-5','M4 17v-5h5','M5.6 9A7 7 0 0 1 18 6l2 6','M4 12l2 6a7 7 0 0 0 12.4-3'],
  bell:['M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9','M10 21h4'],
  plus:['M12 5v14','M5 12h14'],
  minus:['M5 12h14'],
  trash:['M3 6h18','M8 6V4h8v2','M19 6l-1 14H6L5 6','M10 11v5','M14 11v5'],
  edit:['M12 20h9','M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z'],
  copy:['M8 8h12v13H8z','M16 8V3H4v13h4'],
  external:['M14 3h7v7','M10 14 21 3','M18 13v7H4V6h7'],
  check:['m5 12 4 4L19 6'],
  cart:['M3 3h2l2.4 12.4A2 2 0 0 0 9.4 17H18','M7 7h14l-2 7H8','M10 21h.01','M18 21h.01'],
  search:['M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z','m21 21-4.35-4.35'],
  clock:['M12 8v4l3 2','M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0'],
  chef:['M6 13a4 4 0 1 1 1-7.87A5 5 0 0 1 17 6a3.5 3.5 0 1 1 1 7H6z','M6 13v8h12v-8','M10 17h4'],
  utensils:['M3 3v7a3 3 0 0 0 6 0V3','M6 3v18','M18 3v18','M18 3a4 4 0 0 0-4 4v4h4'],
  printer:['M6 9V3h12v6','M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2','M6 14h12v7H6z'],
  qr:['M3 3h7v7H3z','M14 3h7v7h-7z','M3 14h7v7H3z','M14 14h3v3h-3z','M20 14v2','M17 20h4v1'],
  image:['M3 3h18v18H3z','m3 16 5-5 4 4 3-3 6 6','M8.5 8.5h.01'],
  smartphone:['M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z','M11 18h2'],
}
export default function Icon({name,size=18,strokeWidth=1.9,className='',...props}){
 const d=paths[name]||paths.dashboard
 return <svg className={'st-icon '+className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...props}>{d.map((part,i)=><path key={i} d={part}/>)}</svg>
}
