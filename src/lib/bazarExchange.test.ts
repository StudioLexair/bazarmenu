import { describe, expect, it } from 'vitest';
import { conversionQuote, convertCurrency } from './bazarExchange';
describe('Bazar exact 1:10 exchange quotes', () => {
 it('quotes both directions without a second bonus',()=>{expect(conversionQuote('bazr',100)).toBe(1000);expect(conversionQuote('baz',1000)).toBe(100);});
 it('accepts exact fractional units',()=>{expect(conversionQuote('bazr',0.01)).toBe(0.1);expect(conversionQuote('baz',0.1)).toBe(0.01);});
 it.each([0,-1,NaN,Infinity,0.001,10000001])('rejects invalid amount %s',(n)=>expect(conversionQuote('bazr',n)).toBeNull());
 it('rejects dust that would require rounding',()=>expect(conversionQuote('baz',0.11)).toBeNull());
 it('conserves value over repeated round trips',()=>{let b=12.34;for(let i=0;i<100;i++){b=conversionQuote('baz',conversionQuote('bazr',b)!)!;}expect(b).toBe(12.34);});
 it('requires a real, positive manually supplied currency rate',()=>{expect(convertCurrency(20,500)).toBe(10000);expect(convertCurrency(20,0)).toBeNull();expect(convertCurrency(20,NaN)).toBeNull();expect(convertCurrency(-1,500)).toBeNull();});
});
