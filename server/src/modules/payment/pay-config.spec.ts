import { describe, expect, it } from '@jest/globals'

import { mapAlipayNotification, parseAlipayQueryResult, yuanToFen } from './alipay.provider'
import { validateChannelAssembly } from './pay-config'
import { mapWechatTradeState, parseWechatQueryResult } from './wechat.provider'

describe('微信 trade_state 三态映射（商城核对契约）', () => {
  it('SUCCESS 应判定已付', () => {
    expect(mapWechatTradeState('SUCCESS', false).paid).toBe(true)
  })

  it('CLOSED / REVOKED 应判定确定关闭未付（唯一可释放情形）', () => {
    expect(mapWechatTradeState('CLOSED', false).closedUnpaid).toBe(true)
    expect(mapWechatTradeState('REVOKED', false).closedUnpaid).toBe(true)
  })

  it('交易不存在且本地支付截止已过应判定确认未付；未过时保持等待不关单', () => {
    expect(mapWechatTradeState('ORDERNOTEXIST', true).closedUnpaid).toBe(true)
    expect(mapWechatTradeState('ORDERNOTEXIST', false).closedUnpaid).toBeUndefined()
  })

  it('NOTPAY / USERPAYING / PAYERROR 不应触发关单释放', () => {
    for (const state of ['NOTPAY', 'USERPAYING', 'PAYERROR']) {
      const result = mapWechatTradeState(state, true)
      expect(result.paid).toBe(false)
      expect(result.closedUnpaid).toBeUndefined()
    }
  })

  it('查单响应缺 trade_state 应抛错（调用方记结果不明）', () => {
    expect(() => parseWechatQueryResult({}, true)).toThrow('trade_state')
  })

  it('已付响应应回填流水号与实收金额（分）', () => {
    const result = parseWechatQueryResult({
      out_trade_no: 'KR1', transaction_id: 'wx-1', trade_state: 'SUCCESS', amount: { total: 1000 },
    }, false)
    expect(result.paid).toBe(true)
    expect(result.tradeNo).toBe('wx-1')
    expect(result.received).toBe(1000)
    expect(result.channelOrderNo).toBe('KR1')
  })
})

describe('支付宝查单与通知映射', () => {
  it('TRADE_SUCCESS / TRADE_FINISHED 应判定已付并回填金额（元转分）', () => {
    for (const status of ['TRADE_SUCCESS', 'TRADE_FINISHED']) {
      const result = parseAlipayQueryResult({ code: '10000', trade_status: status, trade_no: 'ali-1', total_amount: '10.00', out_trade_no: 'KR1' }, false)
      expect(result.paid).toBe(true)
      expect(result.received).toBe(1000)
      expect(result.tradeNo).toBe('ali-1')
    }
  })

  it('TRADE_CLOSED 应判定确定关闭未付', () => {
    expect(parseAlipayQueryResult({ code: '10000', trade_status: 'TRADE_CLOSED' }, false).closedUnpaid).toBe(true)
  })

  it('交易不存在（40004）：本地已超时判确认未付，未超时判结果不明', () => {
    expect(parseAlipayQueryResult({ code: '40004', sub_code: 'ACQ.TRADE_NOT_EXIST' }, true).closedUnpaid).toBe(true)
    expect(parseAlipayQueryResult({ code: '40004' }, false).unknown).toBe(true)
  })

  it('非 10000 且非 40004 应判定结果不明（不抛错不关单）', () => {
    expect(parseAlipayQueryResult({ code: '20000' }, true).unknown).toBe(true)
  })

  it('元转分应消浮点误差', () => {
    expect(yuanToFen('10.00')).toBe(1000)
    expect(yuanToFen('0.1')).toBe(10)
    expect(yuanToFen('19.99')).toBe(1999)
  })

  it('通知映射：成功态回填订单与流水；非成功态不含流水（回调按无效处理）', () => {
    const ok = mapAlipayNotification({ out_trade_no: 'KR1', trade_no: 'ali-1', trade_status: 'TRADE_SUCCESS', total_amount: '10.00' })
    expect(ok).toMatchObject({ orderNo: 'KR1', tradeNo: 'ali-1', received: 1000 })
    const closed = mapAlipayNotification({ out_trade_no: 'KR1', trade_status: 'TRADE_CLOSED' })
    expect(closed?.orderNo).toBe('KR1')
    expect(closed && 'tradeNo' in closed && closed.tradeNo !== undefined).toBe(false)
    expect(mapAlipayNotification({ trade_status: 'TRADE_SUCCESS' })).toBeNull()
  })
})

describe('渠道装配纪律（P10 fail-fast）', () => {
  it('非生产任意组合均合法', () => {
    expect(validateChannelAssembly('development', false, false, false)).toBeNull()
    expect(validateChannelAssembly('development', true, false, false)).toBeNull()
  })

  it('生产两渠道齐备合法', () => {
    expect(validateChannelAssembly('production', true, true, false)).toBeNull()
  })

  it('生产全未配置：默认拒绝，降级开关豁免', () => {
    expect(validateChannelAssembly('production', false, false, false)).toContain('均未配置')
    expect(validateChannelAssembly('production', false, false, true)).toBeNull()
  })

  it('生产部分填写：任何开关都不豁免（配一半比不配更危险）', () => {
    expect(validateChannelAssembly('production', true, false, false)).toContain('部分填写')
    expect(validateChannelAssembly('production', true, false, true)).toContain('部分填写')
    expect(validateChannelAssembly('production', false, true, false)).toContain('部分填写')
  })
})
