// =========================================================================
// Declarative Core System Definitions (System 1: GB1/ACM1, System 2: GB2/ACM2)
// =========================================================================

export function createSys1Config() {
  return {
    baseX: 1805, batLabel: 'GB1', acmLabel: 'ACM1',
    qfMain: 'QF1', qfStandby: 'QF3', qfAcm: 'QF24',
    kmId: 'KM1', kc1Id: 'KC1', kc3Id: 'KC3', kc5Id: 'KC5',
    vdbMain: 'VDB1', vdbStandby: 'VDB9', vdbLatch: 'VDB11',
    vdbKm: 'VDB3', vdbKc1: 'VDB5', vdbKc3: 'VDB7', vdbKc5: 'VDB13',
    w101Key: 'w101', w102Key: 'w102', w105Key: 'w105', w103aKey: 'w103a', w103Key: 'w103',
    w106Key: 'w106', w106aKey: 'w106a', w107Key: 'w107', w124Key: 'w124',
    w101Num: '101', w102Num: '102', w105Num: '105', w103aNum: '103a', w103Num: '103',
    w106Num: '106', w106aNum: '106a', w107Num: '107', w124Num: '124',
    acmRunKey: 'acm1Running', acmChargeKey: 'acm1ChargingGB1', includeDX89: true
  };
}

export function createSys2Config() {
  return {
    baseX: 2580, batLabel: 'GB2', acmLabel: 'ACM2',
    qfMain: 'QF2', qfStandby: 'QF4', qfAcm: 'QF25',
    kmId: 'KM2', kc1Id: 'KC2', kc3Id: 'KC4', kc5Id: 'KC6',
    vdbMain: 'VDB2', vdbStandby: 'VDB10', vdbLatch: 'VDB12',
    vdbKm: 'VDB4', vdbKc1: 'VDB6', vdbKc3: 'VDB8', vdbKc5: 'VDB14',
    w101Key: 'w111', w102Key: 'w112', w105Key: 'w115', w103aKey: 'w113a', w103Key: 'w113',
    w106Key: 'w116', w106aKey: 'w116a', w107Key: 'w117', w124Key: 'w125',
    w101Num: '111', w102Num: '112', w105Num: '115', w103aNum: '113a', w103Num: '113',
    w106Num: '116', w106aNum: '116a', w107Num: '117', w124Num: '125',
    acmRunKey: 'acm2Running', acmChargeKey: 'acm2ChargingGB2', includeDX89: false
  };
}
