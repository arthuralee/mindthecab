/** Exact instrument artwork; generated photography never supplies calibration or needles. */
export function dialFace(radius:number,maximum:number,angleDegrees:number,step:number,unit:string,labelDivisor=1){
 const c=radius,marks:string[]=[];
 for(let value=0;value<=maximum;value+=step){
  const a=(-180+angleDegrees+2*(180-angleDegrees)*value/maximum)*Math.PI/180;
  const point=(r:number)=>[c+Math.sin(a)*r,c-Math.cos(a)*r];
  const outer=point(radius*.91),inner=point(radius*(value%(step*2)? .82:.77));
  marks.push(`<path d="M${inner[0]} ${inner[1]}L${outer[0]} ${outer[1]}" stroke="#dde3df" stroke-width="${value%(step*2)?1:1.7}"/>`);
  if(value%(step*2)===0){const text=point(radius*.61);marks.push(`<text x="${text[0]}" y="${text[1]}">${value/labelDivisor}</text>`);}
 }
 return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${radius*2}" height="${radius*2}" viewBox="0 0 ${radius*2} ${radius*2}"><circle cx="${c}" cy="${c}" r="${radius*.99}" fill="#111618" stroke="#343c3b"/><g fill="#f0eee3" font-family="Arial,sans-serif" font-size="${radius*.16}" text-anchor="middle" dominant-baseline="middle">${marks.join('')}<text x="${c}" y="${c+radius*.32}" font-size="${radius*.14}">${unit}</text></g></svg>`);
}
export function needleImage(){return Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="16" height="92"><path d="M8 1L10 78L9 88L7 88L6 78Z" fill="#fff"/><circle cx="8" cy="80" r="4" fill="#fff"/></svg>');}
export function speedDigits(){return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="25" height="340">${Array.from({length:10},(_,n)=>`<text x="12.5" y="${n*34+17}" text-anchor="middle" dominant-baseline="central" fill="#bee8d9" font-family="monospace" font-size="29">${n}</text>`).join('')}</svg>`);}
export function doorLamp(width:number,height:number,closed:boolean){return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect x="1" y="1" width="${width-2}" height="${height-2}" rx="3" fill="${closed?'#124c32':'#614019'}" stroke="${closed?'#69ae7d':'#dbb36e'}"/><text x="${width/2}" y="${height/2}" text-anchor="middle" dominant-baseline="central" font-family="Arial,sans-serif" font-size="${height*.27}" fill="${closed?'#b7edbd':'#ffe1a3'}">DOORS ${closed?'CLOSED':'OPEN'}</text></svg>`);}
export function screenFace(){return Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="128" height="78"><rect width="128" height="78" rx="2" fill="#0b1518"/><g fill="#8baca6" font-family="Arial,sans-serif" font-size="9"><text x="9" y="13">C341</text><text x="91" y="66">km/h</text></g></svg>');}
