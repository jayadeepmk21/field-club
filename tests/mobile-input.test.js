import test from 'node:test';
import assert from 'node:assert/strict';
import { NativeTypingInput } from '../client/mobile-input.js';
import { applyTypingKey, createTypingState } from '../shared/typing.js';

function harness(passage = 'past the trees') {
  const listeners = new Map(), state = createTypingState(), keys = [];
  let active = true, blocked = 0;
  const input = {
    value:'', selectionStart:0, selectionEnd:0,
    setSelectionRange(start,end) { this.selectionStart = start; this.selectionEnd = end; },
    addEventListener(name,listener) { listeners.set(name,listener); },
    removeEventListener(name) { listeners.delete(name); },
  };
  const setValue = value => { input.value = value; input.setSelectionRange(value.length,value.length); };
  const controller = new NativeTypingInput(input, {
    isActive:()=>active,
    sendKey:(key,event,source)=> {
      keys.push({key,source}); applyTypingKey(state,passage,key,1000);
      controller.sync(state.wordInput);
      return true;
    },
    onBlocked:()=>blocked++,
    now:()=>100,
  });
  const event = (type,props={}) => {
    const data = {cancelable:true,defaultPrevented:false,timeStamp:100,...props};
    data.preventDefault = () => { if(data.cancelable) data.defaultPrevented = true; };
    listeners.get(type)?.(data);
    return data;
  };
  const edit = (value,inputType='insertText',data=value.at(-1),props={}) => {
    const before = event('beforeinput',{inputType,data,...props});
    if(!before.defaultPrevented) {
      setValue(value);
      event('input',{inputType,data,...props});
    }
    return before;
  };
  return {controller,input,state,keys,setValue,event,edit,setActive:value=>active=value,get blocked(){return blocked;}};
}

test('touch letters predict immediately with mistakes, Backspace and Space using the shared rules',()=> {
  const h = harness();
  for(const char of 'px') h.edit(h.input.value+char,'insertText',char);
  assert.equal(h.state.wordInput,'px'); assert.equal(h.state.errors,1);
  h.edit('p','deleteContentBackward',null);
  for(const char of 'ast') h.edit(h.input.value+char,'insertText',char);
  h.edit('past ','insertText',' ');
  assert.equal(h.state.wordIndex,1); assert.equal(h.state.correct,5);
  assert.equal(h.input.value,'');
  assert.deepEqual(h.keys.map(entry=>entry.key),['p','x','Backspace','a','s','t',' ']);
  assert.ok(h.keys.every(entry=>entry.source==='virtual'));
});

test('Android cumulative composition earns one key per new letter and keeps the composing buffer intact',()=> {
  const h = harness(); h.event('compositionstart');
  for(const word of ['p','pa','pas','past']) {
    h.edit(word,'insertCompositionText',word,{cancelable:false,isComposing:true});
    h.controller.sync(h.state.wordInput);
    assert.equal(h.input.value,word);
  }
  h.edit('past','insertCompositionText','past',{cancelable:false,isComposing:true});
  h.event('compositionend',{data:'past'});
  h.edit('past','insertFromComposition','past');
  assert.deepEqual(h.keys.map(entry=>entry.key),[...'past']);
  assert.equal(h.state.correct,4); assert.equal(h.state.wordInput,'past');
  assert.ok(h.keys.every(entry=>entry.source==='composition'));
});

test('a composition crossing Space retains its native context and commits just the next active word',()=> {
  const h = harness(); h.event('compositionstart');
  for(const word of ['p','pa','pas','past','past ','past t']) h.edit(word,'insertCompositionText',word,{cancelable:false,isComposing:true});
  assert.equal(h.state.wordIndex,1); assert.equal(h.state.wordInput,'t');
  assert.equal(h.input.value,'past t');
  h.event('compositionend',{data:'t'});
  assert.equal(h.input.value,'t');
  assert.deepEqual(h.keys.map(entry=>entry.key),[...'past t']);
});

test('physical keydown plus a redundant browser input cannot double-count the same key',()=> {
  const h = harness();
  h.controller.hardwareKey('p');
  applyTypingKey(h.state,'past the trees','p',1000); h.controller.sync(h.state.wordInput);
  const before = h.edit('pp','insertText','p');
  assert.equal(before.defaultPrevented,true); assert.equal(h.keys.length,0);
  // A non-conforming browser can still send input after a prevented edit.
  h.setValue('pp'); h.event('input',{inputType:'insertText',data:'p'});
  assert.equal(h.input.value,'p'); assert.equal(h.state.correct,1);
  h.controller.hardwareKeyUp();
  h.edit('pa','insertText','a');
  assert.deepEqual(h.keys.map(entry=>entry.key),['a']);
});

test('input alone and non-cancelable beforeinput both accept only one suffix letter',()=> {
  const h = harness();
  h.setValue('p'); h.event('input',{inputType:'insertText',data:'p'});
  h.edit('pa','insertText','a',{cancelable:false});
  h.setValue('pas'); h.event('input',{inputType:'insertText',data:null});
  assert.deepEqual(h.keys.map(entry=>entry.key),[...'pas']);
  assert.equal(h.state.correct,3);
});

test('a canceled beforeinput does not swallow a later input-only edit from another keyboard task',async()=> {
  const h = harness(); h.edit('p','insertText','p');
  await Promise.resolve();
  h.setValue('pa'); h.event('input',{inputType:'insertText',data:'a'});
  assert.deepEqual(h.keys.map(entry=>entry.key),['p','a']);
  assert.equal(h.state.correct,2);
});

test('non-cancelable bulk inserts, suggestions, paste, drop and replacements cannot mint racing keys',()=> {
  const h = harness(); h.edit('p','insertText','p');
  const cases = [
    ['past','insertText','ast'],['past','insertCompositionText','past'],
    ['past','insertFromPaste','ast'],['past','insertFromDrop','ast'],
    ['past','insertReplacementText','past'],['','historyUndo',null],
    ['a','insertText','a'],['p\n','insertText','\n'],['p🙂','insertText','🙂'],
  ];
  for(const [value,type,data] of cases) {
    h.edit(value,type,data,{cancelable:false});
    assert.equal(h.input.value,'p',type);
  }
  assert.deepEqual(h.keys.map(entry=>entry.key),['p']);
  assert.equal(h.state.correct,1); assert.equal(h.blocked,cases.length);
  for(const type of ['paste','drop']) assert.equal(h.event(type).defaultPrevented,true);
});

test('native Backspace can reopen an incorrect word and deleteWordBackward clears its active letters',()=> {
  const h = harness();
  for(const char of 'px ') h.edit(h.input.value+char,'insertText',char);
  h.edit('','deleteContentBackward',null);
  assert.equal(h.state.wordIndex,0); assert.equal(h.input.value,'px');
  h.edit('','deleteWordBackward',null,{cancelable:false});
  assert.equal(h.state.wordInput,''); assert.equal(h.state.correct,0);
  assert.deepEqual(h.keys.map(entry=>entry.key),['p','x',' ','Backspace','DeleteWord']);
});

test('non-cancelable Backspace at an empty native buffer can reopen the preceding incorrect word',()=> {
  const h = harness();
  for(const char of 'px ') h.edit(h.input.value+char,'insertText',char);
  h.edit('','deleteContentBackward',null,{cancelable:false});
  assert.equal(h.state.wordIndex,0); assert.equal(h.input.value,'px');
  assert.deepEqual(h.keys.map(entry=>entry.key),['p','x',' ','Backspace']);
});

test('single-letter composing deletions work without converting a whole composing word into extra keys',()=> {
  const h = harness(); h.event('compositionstart');
  for(const word of ['p','pa','p','pa']) h.edit(word,'insertCompositionText',word,{cancelable:false,isComposing:true});
  h.event('compositionend');
  assert.deepEqual(h.keys.map(entry=>entry.key),['p','a','Backspace','a']);
  assert.equal(h.state.wordInput,'pa'); assert.equal(h.state.correct,2);
});

test('compositionend reconciles a last one-letter DOM update and ignores its later duplicate input',()=> {
  const h = harness(); h.event('compositionstart');
  h.edit('p','insertCompositionText','p',{cancelable:false,isComposing:true});
  h.setValue('pa'); h.event('compositionend',{data:'pa'});
  h.event('input',{inputType:'insertText',data:'a'});
  assert.deepEqual(h.keys.map(entry=>entry.key),['p','a']);
  assert.equal(h.state.correct,2);
});

test('inactive phases restore native edits and selected-text replacements are blocked',()=> {
  const h = harness(); h.setActive(false);
  h.edit('p','insertText','p',{cancelable:false});
  assert.equal(h.input.value,''); assert.equal(h.keys.length,0);
  h.setActive(true); h.edit('p','insertText','p');
  h.input.setSelectionRange(0,1);
  assert.equal(h.edit('a','insertText','a').defaultPrevented,true);
  assert.equal(h.state.wordInput,'p');
});

test('ASCII case and punctuation stay exact and a newline-bearing bulk value is rejected',()=> {
  const h = harness('Past, trees');
  for(const char of 'Past,') h.edit(h.input.value+char,'insertText',char);
  h.edit('Past,a\n','insertText','a\n',{cancelable:false});
  assert.equal(h.state.wordInput,'Past,'); assert.equal(h.state.errors,0);
  assert.deepEqual(h.keys.map(entry=>entry.key),[...'Past,']);
});

test('server reconciliation waits for composition end and disposal removes all native listeners',()=> {
  const h = harness(); h.event('compositionstart');
  h.edit('p','insertCompositionText','p',{cancelable:false,isComposing:true});
  h.controller.sync('');
  assert.equal(h.input.value,'p');
  h.event('compositionend'); assert.equal(h.input.value,'');
  h.controller.dispose(); h.event('beforeinput',{inputType:'insertText',data:'p'});
  assert.equal(h.keys.length,1);
});
