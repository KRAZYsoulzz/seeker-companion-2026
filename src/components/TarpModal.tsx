import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { computeTarp, TarpAction } from '../logic/tarps';
import { useAppStore } from '../logic/store';

const ACTIONS: TarpAction[] = ['Install', 'Detach & Replace', 'Detach & Reset'];

const INSTALL_REPLACE_CARRIERS = [
  { id: 'A', label: 'Schedule A', desc: 'Liberty Mutual, Safeco, State Auto, Nationwide' },
  { id: 'B', label: 'Schedule B', desc: 'All Other Carriers' },
  { id: 'C', label: 'Schedule C', desc: 'Davey Tree Removal' },
  { id: 'D', label: 'Schedule D', desc: 'Travelers' },
];

const RESET_CARRIERS = [
  { id: 'FWN', label: 'Farmers & Westfield', desc: 'Schedule B install pricing ≥ 301 sqft' },
  { id: 'Nationwide', label: 'Nationwide', desc: 'Schedule A install pricing ≥ 301 sqft' },
  { id: 'StateFarm', label: 'State Farm', desc: 'Custom pricing tiers up to 2000 sqft' },
  { id: 'Travelers', label: 'Travelers', desc: 'Flat $50 payroll regardless of size' },
  { id: 'Other', label: 'All Other Carriers', desc: 'Schedule B install pricing ≥ 401 sqft' },
];

export default function TarpModal({ onClose, onSaveAddon }: { onClose: () => void, onSaveAddon?: (name: string, price: number) => void }) {
  const [action, setAction] = useState<TarpAction>('Install');
  const [carrierId, setCarrierId] = useState<string>('B');
  
  const [sqftStr, setSqftStr] = useState('');
  const [lengthStr, setLengthStr] = useState('');
  const [widthStr, setWidthStr] = useState('');
  
  const [customPayStr, setCustomPayStr] = useState('');

  const { addService } = useAppStore();

  // Reset carrier selection when action changes
  const handleActionChange = (newAction: TarpAction) => {
    setAction(newAction);
    if (newAction === 'Detach & Reset') {
      setCarrierId('Other');
    } else {
      setCarrierId('B');
    }
    setCustomPayStr('');
  };

  const length = parseInt(lengthStr) || 0;
  const width = parseInt(widthStr) || 0;
  const directSqft = parseInt(sqftStr) || 0;
  const sqftNum = directSqft > 0 ? directSqft : (length > 0 && width > 0 ? length * width : 0);

  const result = sqftNum > 0 ? computeTarp(action, carrierId, sqftNum) : { invoice: 0, pay: 0 };
  const needsCustom = !!result.needsCustomAmount;
  
  const customPay = parseFloat(customPayStr) || 0;
  const finalPay = needsCustom ? customPay : result.pay;
  const finalInvoice = needsCustom ? customPay * 2 : result.invoice;

  let activeCarriers = [...INSTALL_REPLACE_CARRIERS];
  if (action === 'Detach & Replace') {
    activeCarriers.push({ id: 'StateFarm', label: 'State Farm', desc: 'Follows Schedule A (Overrides 1501-3000 sqft)' });
  }
  if (action === 'Detach & Reset') {
    activeCarriers = [...RESET_CARRIERS];
  }

  const handleAdd = () => {
    if (sqftNum <= 0) return;
    if (needsCustom && customPay <= 0) return;
    
    const carrierLabel = activeCarriers.find(c => c.id === carrierId)?.label || carrierId;
    const name = `Tarp — ${carrierLabel} (${action}) — ${sqftNum} sqft`;
    
    if (onSaveAddon) {
      onSaveAddon(name, finalPay);
    } else {
      addService(name, finalPay);
    }
    
    onClose();
  };

  return (
    <ScrollView
      contentContainerStyle={{ paddingHorizontal: 28, paddingBottom: 40 }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
    >
      {/* Action Selector */}
      <Text style={s.label}>ACTION TYPE</Text>
      <View style={{ marginBottom: 20 }}>
        {ACTIONS.map(act => {
          const active = action === act;
          return (
            <TouchableOpacity
              key={act}
              onPress={() => handleActionChange(act)}
              activeOpacity={0.7}
              style={{ marginBottom: 8 }}
              accessibilityRole="radio"
              accessibilityLabel={act}
              accessibilityState={{ selected: active }}
            >
              <LinearGradient
                colors={active ? ['#2A2E35', '#1D2027'] : ['#17191E', '#22262D']}
                style={[s.listOption, active && s.listOptionActive, { paddingVertical: 14 }]}
                start={{x:0,y:0}} end={{x:0,y:1}}
              >
                <View style={s.radioRow}>
                  <View style={[s.radio, active && s.radioActive]}>
                    {active && <View style={s.radioDot} />}
                  </View>
                  <Text style={[s.listLabel, { marginBottom: 0 }, active && s.listLabelActive]}>{act}</Text>
                </View>
              </LinearGradient>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Carrier Selector */}
      <Text style={s.label}>CARRIER / SCHEDULE</Text>
      <View style={{ marginBottom: 20 }}>
        {activeCarriers.map(opt => {
          const active = carrierId === opt.id;
          return (
            <TouchableOpacity
              key={opt.id}
              onPress={() => setCarrierId(opt.id)}
              activeOpacity={0.7}
              style={{ marginBottom: 8 }}
              accessibilityRole="radio"
              accessibilityLabel={`${opt.label}. ${opt.desc}`}
              accessibilityState={{ selected: active }}
            >
              <LinearGradient
                colors={active ? ['#2A2E35', '#1D2027'] : ['#17191E', '#22262D']}
                style={[s.listOption, active && s.listOptionActive]}
                start={{x:0,y:0}} end={{x:0,y:1}}
              >
                <View style={s.radioRow}>
                  <View style={[s.radio, active && s.radioActive]}>
                    {active && <View style={s.radioDot} />}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[s.listLabel, active && s.listLabelActive]}>{opt.label}</Text>
                    <Text style={s.listDesc}>{opt.desc}</Text>
                  </View>
                </View>
              </LinearGradient>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Sq Ft */}
      <Text style={s.label}>SQ FT (OR ENTER L×W)</Text>
      <View style={s.inputWrap}>
        <LinearGradient colors={['#17191E', '#22262D']} style={s.textInputWrapper} start={{x:0,y:0}} end={{x:0,y:1}}>
          <TextInput style={s.numberInput} placeholder="0" placeholderTextColor="#8E9BAE" keyboardType="number-pad" value={sqftStr} onChangeText={setSqftStr} accessibilityLabel="Square feet" />
        </LinearGradient>
      </View>

      {/* Length × Width */}
      <View style={s.lxwRow}>
        <View style={{ flex: 1 }}>
          <Text style={s.label}>LENGTH (FT)</Text>
          <View style={s.inputWrap}>
            <LinearGradient colors={['#17191E', '#22262D']} style={s.textInputWrapper} start={{x:0,y:0}} end={{x:0,y:1}}>
              <TextInput style={s.numberInput} placeholder="0" placeholderTextColor="#8E9BAE" keyboardType="number-pad" value={lengthStr} onChangeText={setLengthStr} accessibilityLabel="Length in feet" />
            </LinearGradient>
          </View>
        </View>
        <View style={{ width: 16 }} />
        <View style={{ flex: 1 }}>
          <Text style={s.label}>WIDTH (FT)</Text>
          <View style={s.inputWrap}>
            <LinearGradient colors={['#17191E', '#22262D']} style={s.textInputWrapper} start={{x:0,y:0}} end={{x:0,y:1}}>
              <TextInput style={s.numberInput} placeholder="0" placeholderTextColor="#8E9BAE" keyboardType="number-pad" value={widthStr} onChangeText={setWidthStr} accessibilityLabel="Width in feet" />
            </LinearGradient>
          </View>
        </View>
      </View>

      {/* Custom Amount for State Farm > 2000 */}
      {needsCustom && (
        <View style={{ marginBottom: 20 }}>
          <Text style={[s.label, { color: '#E5C87E' }]}>NO SET INVOICE PRICE (ENTER PAYROLL $)</Text>
          <View style={s.inputWrap}>
            <LinearGradient colors={['#2A2E35', '#1D2027']} style={[s.textInputWrapper, { borderColor: '#E5C87E', borderWidth: 1 }]} start={{x:0,y:0}} end={{x:0,y:1}}>
              <TextInput style={s.numberInput} placeholder="0.00" placeholderTextColor="#8E9BAE" keyboardType="decimal-pad" value={customPayStr} onChangeText={setCustomPayStr} accessibilityLabel="Custom payroll amount" />
            </LinearGradient>
          </View>
        </View>
      )}

      {/* Result */}
      <View style={s.resultWrap}>
        <LinearGradient colors={['#2A2D35', '#1B1E23']} style={s.resultInner} start={{x:0,y:0}} end={{x:0,y:1}}>
          {sqftNum > 0 ? (
            <>
              <Text style={s.resultLabel}>{action.toUpperCase()} — {sqftNum} SQFT</Text>
              {needsCustom ? (
                <>
                  <Text style={s.resultAmount}>${finalPay.toFixed(2)}</Text>
                  <Text style={s.resultSub}>Custom Price Applied</Text>
                </>
              ) : (
                <>
                  <Text style={s.resultAmount}>${finalPay.toFixed(2)}</Text>
                  <Text style={s.resultSub}>Invoice: ${finalInvoice.toFixed(2)} · Your pay: ${finalPay.toFixed(2)}</Text>
                </>
              )}
            </>
          ) : (
            <Text style={s.resultPlaceholder} maxFontSizeMultiplier={1.6}>Enter square feet to calculate.</Text>
          )}
        </LinearGradient>
      </View>

      {/* Add Button */}
      <TouchableOpacity
        style={[s.addBtnWrap, (sqftNum <= 0 || (needsCustom && customPay <= 0)) && s.addBtnDisabled]}
        disabled={sqftNum <= 0 || (needsCustom && customPay <= 0)}
        onPress={handleAdd}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel="Add tarp to ticket"
        accessibilityState={{ disabled: sqftNum <= 0 || (needsCustom && customPay <= 0) }}
      >
        <LinearGradient
          colors={(sqftNum > 0 && (!needsCustom || customPay > 0)) ? ['#E5C87E', '#C4A836'] : ['#2B2F38', '#1D2027']}
          style={s.addBtnInner}
          start={{x:0,y:0}} end={{x:0,y:1}}
        >
          <Text style={[s.addBtnText, (sqftNum <= 0 || (needsCustom && customPay <= 0)) && s.addBtnTextDisabled]}>Add Tarp</Text>
        </LinearGradient>
      </TouchableOpacity>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  label: { color: '#8E9BAE', fontSize: 11, fontWeight: '800', letterSpacing: 2, marginBottom: 10, marginLeft: 4 },

  // List selector
  listOption: { borderRadius: 18, padding: 18, borderTopWidth: 1, borderTopColor: '#0E1013', borderBottomWidth: 1, borderBottomColor: '#303540' },
  listOptionActive: { borderTopColor: '#3A404D', borderBottomColor: '#0E1013' },
  radioRow: { flexDirection: 'row', alignItems: 'center' },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: '#3A404D', alignItems: 'center', justifyContent: 'center', marginRight: 14 },
  radioActive: { borderColor: '#E2C275' },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#E2C275' },
  listLabel: { color: '#FFFFFF', fontSize: 16, fontWeight: '700', marginBottom: 4 },
  listLabelActive: { color: '#E2C275' },
  listDesc: { color: '#A0ADC0', fontSize: 13, fontWeight: '600', lineHeight: 18 },

  // Inputs
  inputWrap: { borderRadius: 16, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.3, shadowRadius: 4, elevation: 3, marginBottom: 20 },
  textInputWrapper: { borderRadius: 16, borderTopWidth: 1, borderTopColor: '#0E1013', borderBottomWidth: 1, borderBottomColor: '#2A2E35' },
  numberInput: { color: '#FFFFFF', fontSize: 20, fontWeight: '800', paddingHorizontal: 18, paddingVertical: 14 },
  lxwRow: { flexDirection: 'row' },

  // Result
  resultWrap: { borderRadius: 20, shadowColor: '#000', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.25, shadowRadius: 10, elevation: 4, marginBottom: 28 },
  resultInner: { padding: 24, borderRadius: 20, alignItems: 'center', borderTopWidth: 1, borderTopColor: '#3A404D', borderBottomWidth: 1, borderBottomColor: '#0E1013' },
  resultLabel: { color: '#8E9BAE', fontSize: 10, fontWeight: '800', letterSpacing: 2, marginBottom: 8 },
  resultAmount: { color: '#E2C275', fontSize: 36, fontWeight: '900', letterSpacing: -1 },
  resultSub: { color: '#A0ADC0', fontSize: 13, marginTop: 8, fontWeight: '600' },
  resultPlaceholder: { color: '#A0ADC0', fontSize: 15, fontWeight: '600' },

  // Button
  addBtnWrap: { borderRadius: 28, shadowColor: '#C4A836', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 8, elevation: 4 },
  addBtnDisabled: { shadowOpacity: 0, elevation: 0 },
  addBtnInner: { paddingVertical: 16, borderRadius: 28, alignItems: 'center', borderTopWidth: 1, borderTopColor: '#FFEEB5', borderBottomWidth: 1, borderBottomColor: '#8C741D' },
  addBtnText: { color: '#2A240A', fontSize: 17, fontWeight: '800', letterSpacing: 0.5 },
  addBtnTextDisabled: { color: '#8E9BAE' },
});
