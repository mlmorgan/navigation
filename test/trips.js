// Real trips: tap these roads and see whether they join up, and what the notes say.
const {X,at,solve,build,text,stats}=require('./load.js');
// gaps left at each end, and where a road is missing on purpose
const HOLES={'York to Penrith':3,'Penrith to Edinburgh':2,'Belfast to Derry':2,Cornwall:2,'London to Cambridge':3};
const T={
 'York to Penrith':[[-1.1049,53.9466],[-2.7527,54.6641],[['A66',[-2.2,54.53]],['A1(M)',[-1.55,54.2]],['A64',[-1.2,53.9]],['A1036',[-1.105,53.944]]]],
 'Penrith to Edinburgh':[[-2.7527,54.6641],[-3.19,55.95],[['M6',[-2.9,54.9]],['A74(M)',[-3.36,55.12]],['A702',[-3.4,55.7]]]],
 'Belfast to Derry':[[-5.93,54.597],[-7.32,54.996],[['M2',[-6.0,54.68]],['M22',[-6.3,54.74]],['A6',[-6.8,54.85]]]],
 'Cornwall':[[-5.05,50.26],[-5.48,50.21],[['A390',[-5.1,50.26]],['A30',[-5.3,50.22]]]],
 'London to Cambridge':[[-.0754,51.5265],[.1218,52.2053],[['M11',[.12,51.9]],['A10',[-.076,51.527]],['A406',[-.02,51.61]]]],
};
for(const [n,[a,b,L]] of Object.entries(T)){const t=Date.now(),s=at(a),e=at(b),l=build(L,s,e),R=solve(l,s,e);console.log(`\n== ${n}: ${R.done?'joins up':'gaps '+R.gaps+' '+R.gaps.map(p=>p&&p<l.length?X.why(l,p,s,e):'').join('')} (${Date.now()-t} ms)`);console.log(text(R).map(x=>'  '+x).join('\n'));if(+R.holes!==HOLES[n]){process.exitCode=1;console.log('  FAILED: expected',HOLES[n],'gaps')}}
console.log(stats(),process.memoryUsage().heapUsed/1e6|0,'MB in memory');
