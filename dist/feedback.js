let audio;

function paper(context, start) {
 const buffer=context.createBuffer(1,Math.round(context.sampleRate*.086),context.sampleRate);
 const samples=buffer.getChannelData(0);
 for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
 const source=context.createBufferSource(),filter=context.createBiquadFilter(),gain=context.createGain();
 source.buffer=buffer;
 filter.type='bandpass';filter.frequency.value=2350;filter.Q.value=.72;
 gain.gain.setValueAtTime(.0001,start);
 gain.gain.exponentialRampToValueAtTime(.11,start+.015);
 gain.gain.exponentialRampToValueAtTime(.0001,start+.085);
 source.connect(filter);filter.connect(gain);gain.connect(context.destination);
 source.start(start);
}

function tone(context, start, from, to, volume, length, type='sine') {
 const osc=context.createOscillator(),gain=context.createGain();
 osc.type=type;
 osc.frequency.setValueAtTime(from,start);
 osc.frequency.exponentialRampToValueAtTime(to,start+length*.75);
 gain.gain.setValueAtTime(.0001,start);
 gain.gain.exponentialRampToValueAtTime(volume,start+.006);
 gain.gain.exponentialRampToValueAtTime(.0001,start+length);
 osc.connect(gain);gain.connect(context.destination);
 osc.start(start);osc.stop(start+length+.005);
}

export function playFeedback(kind,settings={}){
 if(settings.haptics&&kind!=='flip'&&typeof navigator!=='undefined'&&navigator.vibrate){
  navigator.vibrate(kind==='decide'?18:8);
 }
 if(!settings.sound||typeof window==='undefined')return;
 try{
  const Audio=window.AudioContext||window.webkitAudioContext;
  if(!Audio)return;
  audio??=new Audio();
  if(audio.state==='suspended')audio.resume().catch(()=>{});
  const start=audio.currentTime;
  if(kind==='flip')paper(audio,start);
  else if(kind==='reveal'){
   tone(audio,start,480,320,.044,.09,'triangle');
   tone(audio,start,910,710,.018,.055);
  }else tone(audio,start,kind==='decide'?660:260,kind==='decide'?880:520,.05,.13);
 }catch{}
}
