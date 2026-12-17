// 公開用に dist/ を build/karaage-yamamori/ へコピーする（dist/ は編集対象なので消さない）。
// 公開URL https://game.chozo.net/karaage-yamamori/ が build/karaage-yamamori/index.html に対応する。
import {rmSync,mkdirSync,cpSync,copyFileSync} from 'node:fs';
rmSync('build',{recursive:true,force:true});
mkdirSync('build/karaage-yamamori',{recursive:true});
cpSync('dist','build/karaage-yamamori',{recursive:true,filter:src=>!src.endsWith('.DS_Store')});
// favicon と OGP は public/ が原本。
for(const f of ['favicon.svg','ogp.png'])copyFileSync('public/'+f,'build/karaage-yamamori/'+f);
console.log('build/karaage-yamamori/ を作りました');
