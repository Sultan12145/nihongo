(() => {
const normalized = value => value.normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0)-0x60));
const syllables = new Map()
for(const [prefix,row] of Object.entries({'':'あいうえお',k:'かきくけこ',g:'がぎぐげご',s:'さしすせそ',z:'ざじずぜぞ',t:'たちつてと',d:'だぢづでど',n:'なにぬねの',h:'はひふへほ',b:'ばびぶべぼ',p:'ぱぴぷぺぽ',m:'まみむめも',r:'らりるれろ'})){
  Array.from(row).forEach((kana,i)=>syllables.set(prefix+'aiueo'[i],kana))
}
for(const [key,value] of Object.entries({shi:'し',chi:'ち',tsu:'つ',fu:'ふ',ji:'じ',ya:'や',yu:'ゆ',yo:'よ',wa:'わ',wo:'を',wi:'うぃ',we:'うぇ',fa:'ふぁ',fi:'ふぃ',fe:'ふぇ',fo:'ふぉ',vu:'ゔ',she:'しぇ',che:'ちぇ',je:'じぇ'}))syllables.set(key,value)
for(const [prefix,kana] of Object.entries({ky:'き',gy:'ぎ',sh:'し',sy:'し',j:'じ',zy:'じ',ch:'ち',ty:'ち',ny:'に',hy:'ひ',by:'び',py:'ぴ',my:'み',ry:'り'}))
  for(const [suffix,small] of Object.entries({a:'ゃ',u:'ゅ',o:'ょ'}))syllables.set(prefix+suffix,kana+small)
function romanReading(input){
  if(!/^[a-zāīūēōâîûêô'’ -]+$/u.test(input))return ''
  const vowels={ā:'aa',ī:'ii',ū:'uu',ē:'ee',ō:'ou',â:'aa',î:'ii',û:'uu',ê:'ee',ô:'ou'}
  const letters=input.replace(/[āīūēōâîûêô]/gu,c=>vowels[c]).replace(/[ -]/g,'').replaceAll('’',"'")
  let result=''
  for(let i=0;i<letters.length;){
    const c=letters[i],next=letters[i+1]||''
    if(c==='n'&&(next==="'"||!next||!/[aiueoy]/.test(next))){result+='ん';i+=next==="'"?2:1;continue}
    if((c===next&&/[bcdfghjkmprstz]/.test(c))||letters.startsWith('tch',i)){result+='っ';i++;continue}
    const part=[3,2,1].map(n=>letters.slice(i,i+n)).find(key=>syllables.has(key))
    if(!part)return ''
    result+=syllables.get(part);i+=part.length
  }
  return result
}
  self.nihongoReading = { normalized, romanReading };
})();
