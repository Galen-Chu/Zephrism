// SPDX-License-Identifier: MIT
// ZN 解析與序列化測試：每一條語法與錯誤情形（ROADMAP Phase 1 驗收 3）

import { describe, expect, it } from 'vitest';
import examples from '../../../data/examples.json' with { type: 'json' };
import { ROOT_BY_ZH } from '../src/data.js';
import { parseLine, parseText, parseWord, serializeLine, serializeText, serializeWord, ZnError } from '../src/zn.js';

const REN = ROOT_BY_ZH['人']!.code; // 人（B01）
const SHUI = ROOT_BY_ZH['水']!.code;

describe('parseWord：ZN 語法每一條', () => {
  it('字根：代碼', () => {
    expect(parseWord('B01')).toEqual({ root: 'B01' });
  });
  it('字根：中文名', () => {
    expect(parseWord('人')).toEqual({ root: REN });
  });
  it('字根：A＋B 會意（代碼與中文皆可）', () => {
    expect(parseWord('B01+B02')).toEqual({ root: ['B01', 'B02'] });
    expect(parseWord('人+水')).toEqual({ root: [REN, SHUI] });
  });
  it('複合詞 =名稱', () => {
    expect(parseWord('=騙')).toEqual({ root: { compound: '騙' } });
  });
  it('詞性五種', () => {
    expect(parseWord('人.n').pos).toBe('noun');
    expect(parseWord('火.v').pos).toBe('verb');
    expect(parseWord('火.a').pos).toBe('adj');
    expect(parseWord('火.d').pos).toBe('adv');
    expect(parseWord('火.c').pos).toBe('comp');
  });
  it('文法：清單與排序（家族順序 三角→菱點→圓→方）', () => {
    const w = parseWord('人[pl,subj,p1]');
    expect(w.grammar).toEqual(['subj', 'p1', 'pl']);
  });
  it('時態：time 省略＝不上色', () => {
    expect(parseWord('火.v{fut:l}').tense).toEqual({ time: 'fut', aspect: 'l' });
    expect(parseWord('火.v{:m}').tense).toEqual({ time: null, aspect: 'm' });
    expect(parseWord('火.v{past:s}').tense).toEqual({ time: 'past', aspect: 's' });
    expect(parseWord('火.v{now:m}').tense).toEqual({ time: 'now', aspect: 'm' });
  });
  it('質地：五字元 1/0/-', () => {
    expect(parseWord('火.v<111-->').effort).toEqual({ weight: 1, time: 1, space: 1, flow: null, conscious: null });
    expect(parseWord('火.v<----1>').effort).toEqual({ weight: null, time: null, space: null, flow: null, conscious: 1 });
    expect(parseWord('火.v<-1--->').effort).toEqual({ weight: null, time: 1, space: null, flow: null, conscious: null });
  });
  it('樂譜記號 !music', () => {
    expect(parseWord('火.v!repeat').music).toBe('repeat');
  });
  it('全部組合（SPEC 範例）', () => {
    const w = parseWord('火.v[q]{fut:l}<111-->');
    expect(w).toEqual({
      root: ROOT_BY_ZH['火']!.code,
      pos: 'verb',
      grammar: ['q'],
      tense: { time: 'fut', aspect: 'l' },
      effort: { weight: 1, time: 1, space: 1, flow: null, conscious: null },
    });
  });
});

describe('parseLine：行語法', () => {
  it('行首時間與空間記號', () => {
    const l = parseLine('@before #front 人.n');
    expect(l.rows[0]).toEqual({ head: { time: 'before', space: 'front' } });
    expect(l.rows).toHaveLength(2);
  });
  it('行首記號在最前；只 @ 或只 # 皆可', () => {
    expect(parseLine('#far 人.n').rows[0]).toEqual({ head: { space: 'far' } });
    expect(parseLine('@now 人.n').rows[0]).toEqual({ head: { time: 'now' } });
  });
  it('小節線與終止線', () => {
    const l = parseLine('人.n | 人.n ||');
    expect(l.rows).toEqual([{ word: { root: REN, pos: 'noun' } }, { bar: 'single' }, { word: { root: REN, pos: 'noun' } }, { bar: 'end' }]);
  });
  it('指示類自成一列', () => {
    const l = parseLine('鳥.n ~R20 林.n');
    expect(l.rows[1]).toEqual({ relation: 'R20' });
  });
  it('行首記號後直接結束也要保留 head 列', () => {
    expect(parseLine('@now').rows).toEqual([{ head: { time: 'now' } }]);
  });
  it('由下往上：rows 順序＝書寫順序', () => {
    const l = parseLine('人.n 火.v 林.n');
    expect(l.rows.map((r) => ('word' in r ? r.word.pos : null))).toEqual(['noun', 'verb', 'noun']);
  });
});

describe('parseText：多行（由左往右）', () => {
  it('空白行與 // 註解忽略；行數與順序正確', () => {
    const t = parseText('@now 人.n ||\n\n// 註解\n#far 火.v ||');
    expect(t).toHaveLength(2);
    expect(serializeText(t).split('\n')).toHaveLength(2);
    expect(t[0]!.rows[0]).toEqual({ head: { time: 'now' } });
    expect(t[1]!.rows[0]).toEqual({ head: { space: 'far' } });
  });
  it('CRLF 也接受', () => {
    expect(parseText('人.n\r\n火.v')).toHaveLength(2);
  });
});

describe('序列化：正規化形式', () => {
  it('正規化：中文→代碼、文法排序、時態不上色省略 time', () => {
    expect(serializeWord(parseWord('人.n[pl,p1,subj]'))).toBe(`${REN}.n[subj,p1,pl]`);
    expect(serializeWord(parseWord('火.v{:s}'))).toBe(`${ROOT_BY_ZH['火']!.code}.v{:s}`);
    expect(serializeWord(parseWord('=騙.v[neg]{:m}'))).toBe('=騙.v[neg]{:m}');
    expect(serializeWord(parseWord('人+水'))).toBe(`${REN}+${SHUI}`);
  });
  it('idempotence：serialize(parse(s)) 對正規化輸入恆等（全部例句與故事）', () => {
    const all: string[] = [];
    examples.glyphs.forEach((gl: { zn: string }) => all.push(gl.zn));
    examples.sentences.forEach((s: { zn: string }) => all.push(s.zn));
    examples.relations.forEach((r: { zn: string }) => all.push(r.zn));
    examples.story.lines.forEach((l: { zn: string }) => all.push(l.zn));
    for (const zn of all) {
      const once = serializeLine(parseLine(zn));
      expect(serializeLine(parseLine(once))).toBe(once);
    }
  });
  it('round-trip：parse(serialize(parse(s))) 語意相等（全部例句）', () => {
    for (const s of examples.sentences as Array<{ zn: string }>) {
      expect(parseLine(serializeLine(parseLine(s.zn)))).toEqual(parseLine(s.zn));
    }
  });
});

describe('ZN 錯誤情形（訊息為繁中）', () => {
  const throws = (s: string, re?: RegExp) => {
    let err: unknown;
    try { parseLine(s); } catch (e) { err = e; }
    expect(err, `應拋錯：${s}`).toBeInstanceOf(ZnError);
    if (re) expect((err as Error).message).toMatch(re);
  };
  it('不存在的字根（代碼／中文）', () => {
    throws('Q99.n', /找不到字根/);
    throws('不是字根.n', /找不到字根/);
  });
  it('不存在的複合詞', () => {
    throws('=不存在.n', /找不到複合詞/);
  });
  it('錯誤的詞性字元', () => {
    throws('人.x', /無法解析字/);
  });
  it('未知的文法記號', () => {
    throws('人.n[subj,xxx]', /未知的文法記號/);
  });
  it('同家族衝突（三角／菱點／圓／方）', () => {
    throws('人.n[subj,obj]', /家族只能標一個/);
    throws('人.n[p1,p2]', /家族只能標一個/);
    throws('人.n[pl,more]', /家族只能標一個/);
    throws('人.n[neg,q]', /家族只能標一個/);
  });
  it('時態格式錯誤', () => {
    throws('火.v{soon:l}', /無法解析字/);
    throws('火.v{past:x}', /無法解析字/);
  });
  it('質地格式錯誗（長度與字元）', () => {
    throws('火.v<11>', /無法解析字/);
    throws('火.v<1112->', /無法解析字/);
  });
  it('不存在的時間／空間記號', () => {
    throws('@someday 人.n', /找不到時間記號/);
    throws('#nowhere 人.n', /找不到空間記號/);
  });
  it('不存在的指示類', () => {
    throws('~R99 人.n', /找不到指示類/);
  });
  it('不存在的樂譜記號', () => {
    throws('火.v!allegro', /找不到樂譜記號/);
  });
  it('空字串', () => {
    expect(parseLine('   ').rows).toEqual([]);
  });
});
