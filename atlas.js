// Used by both pages.
// Roads drawn as in a UK road atlas: thick blue motorways, green main routes, red A roads, yellow B roads, thin pale lanes. The same tiles, other colours and widths.
// Zoomed out, only the roads you'd cross the country on are drawn, and the smaller ones come in softly as there's room for them.
const ROAD={motorway:['#2f7fd0','#1a5596',[1.6,2.6,4,7.5,11,28]],trunk:['#3fa76c','#21754a',[.5,1,2.1,5,8.5,23]],primary:['#e5695e','#a8382f',[0,0,1.2,4,7.2,21]],secondary:['#f5cd5b','#b18b2b',[0,0,.5,3.2,6.2,17]],tertiary:['#fdf3bd','#bbae78',[0,0,0,2.1,5,15]]},REDS=8;
function atlas(map){
  const Z=[6,7,9,12,14,20],C=Object.entries(ROAD),by=(f,other,far)=>['match',far?FAR:['get','class'],...C.flatMap(([c,v])=>[c,f(v)]),other];
  // below zoom 6 the tiles call every main road a motorway, and only its network says which ones really are; the rest are drawn paler, as there are so many
  const FAR=['match',['coalesce',['get','network'],''],['gb-motorway','ie-motorway'],'motorway','trunk'];
  for(const l of map.getStyle().layers){
    const m=/^(road|bridge|tunnel)_(motorway|trunk_primary|secondary_tertiary|motorway_link|link)(_casing)?$/.exec(l.id);if(!m)continue;
    const edge=m[3],slip=/link/.test(m[2]),w=(v,k)=>{const x=v[2][k]*(slip?.6:1);return x&&edge?x+[0,0,.5,1.5,2.2,3][k]:x};
    const hue=f=>by(v=>f&&v===ROAD.trunk?'#a5d3b8':v[edge?1:0],edge?'#b3a468':'#fdf0a8',f);map.setPaintProperty(l.id,'line-color',['step',['zoom'],hue(true),6,hue()]);
    map.setPaintProperty(l.id,'line-width',['interpolate',['exponential',1.2],['zoom'],...[4.5,5.99].flatMap(z=>[z,by(v=>edge&&v===ROAD.trunk?0:w(v,0),0,true)]),...Z.flatMap((z,k)=>[z,by(v=>w(v,k),edge?k+1:k)])]);
    if(/motorway/.test(m[2]))map.setLayoutProperty(l.id,'line-sort-key',['match',['coalesce',['get','network'],''],'gb-motorway',1,0]);
    if(m[1]==='tunnel'&&!edge)map.setPaintProperty(l.id,'line-opacity',.55);
  }
  // red A roads wait until you're close enough to read them
  for(const l of map.getStyle().layers)if(/_(trunk_primary)(_casing)?$/.test(l.id))map.setPaintProperty(l.id,'line-opacity',['interpolate',['linear'],['zoom'],REDS,['match',['get','class'],'primary',0,1],REDS+1,1]);
  for(const id of['road_minor_casing','road_service_track_casing'])map.setPaintProperty(id,'line-color','#bdb8b0');
  for(const id of['highway-name-major','highway-name-minor'])for(const [k,v] of[['text-color','#333'],['text-halo-color','#fff'],['text-halo-width',2],['text-halo-blur',0]])map.setPaintProperty(id,k,v);      // names stay readable over your route
  // road numbers in the colours of their signs
  for(const [id,bg,rim] of[['no-m','#0b5aa8','#fff'],['no-t','#005c3c','#ffd21f'],['no-a','#fff','#111']]){const c=document.createElement('canvas');c.width=40;c.height=32;const x=c.getContext('2d');for(const [k,f] of[[0,rim],[2.5,bg]]){x.fillStyle=f;x.beginPath();x.roundRect(k,k,40-2*k,32-2*k,7-k);x.fill()}
    map.addImage(id,x.getImageData(0,0,40,32),{pixelRatio:2,stretchX:[[10,30]],stretchY:[[10,22]],content:[7,5,33,27]})}
  const N='highway-shield-non-us',pick=(m,t,a)=>['match',['get','class'],'motorway',m,'trunk',t,a];
  for(const [k,v] of[['icon-image',pick('no-m','no-t','no-a')],['icon-text-fit','both'],['text-font',['Noto Sans Bold']],['text-size',11]])map.setLayoutProperty(N,k,v);
  map.setLayerZoomRange(N,6,24);map.setLayoutProperty(N,'symbol-sort-key',pick(0,1,2));map.setLayoutProperty(N,'symbol-spacing',260);
  map.setPaintProperty(N,'text-color',pick('#fff','#ffd21f','#111'));
}
const LINE='#111';      // your route: no road is this colour
