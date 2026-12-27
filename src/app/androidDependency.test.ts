import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';

const version=(value:string)=>value.split('.').map(Number);
const compare=(a:string,b:string)=>{
  const x=version(a),y=version(b);
  for(let i=0;i<3;i++){const delta=x[i]!-y[i]!;if(delta)return delta;}
  return 0;
};

it('pins the AdMob native UI engine to a concrete version within the installed plugin’s supported range',()=>{
  const props=readFileSync('android/gradle.properties','utf8');
  const plugin=readFileSync('node_modules/@capacitor-community/admob/android/build.gradle','utf8');
  const range=plugin.match(/nativeUIEngineVersion'\)\s*\?:\s*'\[(\d+\.\d+\.\d+),(\d+\.\d+\.\d+)\)'/);
  expect(range,'Review the engine pin if the plugin changes its dependency contract').not.toBeNull();
  const pin=props.match(/^nativeUIEngineVersion=(\d+\.\d+\.\d+)\s*$/m)?.[1];
  expect(pin,'Use an exact version, not a Maven version range').toBeDefined();
  expect(compare(pin!,range![1]!)).toBeGreaterThanOrEqual(0);
  expect(compare(pin!,range![2]!)).toBeLessThan(0);
});
