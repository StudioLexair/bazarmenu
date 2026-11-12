import { describe, expect, it } from 'vitest';
import { businessHoursStatus, defaultSchedule, isValidZone, normalizeSchedule, validTime } from './businessHours';
import { blankDoc, addObject, makeObject, parseDoc, duplicatePage } from './catalogModel';

describe('horario del negocio', () => {
  it('distingue abierto/cerrado, sin configurar, y horario inválido', () => {
    const days = defaultSchedule();
    expect(businessHoursStatus(days, 'UTC', new Date('2026-11-09T10:00:00Z'))).toBe('unconfigured');
    days[0] = { enabled: true, start: '09:00', end: '18:00' };
    expect(businessHoursStatus(days, 'UTC', new Date('2026-11-09T08:59:00Z'))).toBe('closed');
    expect(businessHoursStatus(days, 'UTC', new Date('2026-11-09T09:00:00Z'))).toBe('open');
    expect(businessHoursStatus(days, 'UTC', new Date('2026-11-09T18:00:00Z'))).toBe('closed');
    days[0].end = days[0].start;
    expect(businessHoursStatus(days, 'UTC', new Date())).toBe('invalid');
    expect(businessHoursStatus(days, 'No/Existe', new Date())).toBe('invalid');
    expect(validTime('24:00')).toBe(false);expect(isValidZone('Europe/Madrid')).toBe(true);
  });
  it('maneja turnos nocturnos al pasar de domingo a lunes', () => {
    const days = defaultSchedule();days[6] = { enabled:true,start:'22:00',end:'02:00' };
    expect(businessHoursStatus(days,'UTC',new Date('2026-11-08T21:59:00Z'))).toBe('closed');
    expect(businessHoursStatus(days,'UTC',new Date('2026-11-08T23:59:00Z'))).toBe('open');
    expect(businessHoursStatus(days,'UTC',new Date('2026-11-09T01:59:00Z'))).toBe('open');
    expect(businessHoursStatus(days,'UTC',new Date('2026-11-09T02:00:00Z'))).toBe('closed');
  });
  it('usa la zona indicada y respeta el cambio de hora de verano', () => {
    const days=defaultSchedule();days[6]={enabled:true,start:'01:30',end:'03:30'};
    expect(businessHoursStatus(days,'Europe/Madrid',new Date('2026-03-29T00:59:00Z'))).toBe('open');
    expect(businessHoursStatus(days,'Europe/Madrid',new Date('2026-03-29T01:00:00Z'))).toBe('open');
    expect(businessHoursStatus(days,'Europe/Madrid',new Date('2026-03-29T01:30:00Z'))).toBe('closed');
    expect(businessHoursStatus(days,'America/New_York',new Date('2026-03-29T01:00:00Z'))).toBe('closed');
  });
  it('mantiene datos inválidos como indeterminados sin inventar horarios y conserva datos al duplicar', () => {
    const days=normalizeSchedule([{enabled:true,start:'no',end:'18:00'}]);
    expect(days).toHaveLength(7);expect(businessHoursStatus(days,'UTC',new Date())).toBe('invalid');
    const doc=blankDoc();const h=makeObject('horario');if(h.type!=='horario') throw Error('tipo');
    h.timeZone='Europe/Madrid';h.days[0]={enabled:true,start:'10:00',end:'17:00'};
    const loaded=parseDoc(JSON.parse(JSON.stringify(addObject(doc,doc.homeId,h))))!;
    const item=loaded.pages[0].objects[0];if(item.type!=='horario') throw Error('tipo');
    expect(item.days[0].start).toBe('10:00');expect(item.timeZone).toBe('Europe/Madrid');
    const copy=duplicatePage(loaded,loaded.homeId).doc.pages[1].objects[0];
    expect(copy.type==='horario' && copy.days).toEqual(item.days);
    const raw=JSON.parse(JSON.stringify(loaded));raw.pages[0].objects[0].timeZone='Invalid/Zone';
    const invalid=parseDoc(raw)!.pages[0].objects[0];expect(invalid.type==='horario' && invalid.timeZone).toBe('');
  });
});
