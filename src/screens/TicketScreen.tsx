import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, TextInput, ActivityIndicator,
  StyleSheet, Modal, Platform, KeyboardAvoidingView, Alert, AppState, Keyboard, Linking
} from 'react-native';
import ViewShot from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as FileSystem from 'expo-file-system/legacy';
import { useAppStore, todayStr } from '../logic/store';
import { services, addons } from '../data/services';
import { isTimeBilled, priceByTime } from '../logic/pricing';
import { csvEscape } from '../logic/csv';
import TarpModal from '../components/TarpModal';
import { PrivacyDataButton } from '../components/AboutSheet';
import { ScopeOverlay } from '../../modules/scope-overlay';
import { ANDROID_LATEST_APK_URL, ANDROID_LATEST_VERSION } from '../config/release';

function confirmAction(title: string, message: string, onConfirm: () => void) {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    if (window.confirm(`${title}\n\n${message}`)) onConfirm();
  } else {
    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: onConfirm },
    ]);
  }
}

// ─── Service Card ───
function ServiceCard({ item }: { item: any }) {
  const {
    removeService, updateServiceNotes, updateServiceAddons, updateEngineerTime,
    customAddons, addCustomAddon, removeCustomAddon
  } = useAppStore();
  const [notesOpen, setNotesOpen] = useState(false);
  const [addonModalView, setAddonModalView] = useState<'list' | 'qty' | 'tarp' | null>(null);
  const [timeOpen, setTimeOpen] = useState(false);
  const [draftNote, setDraftNote] = useState(item.notes || '');
  const [draftHours, setDraftHours] = useState(String(item._engTime?.h ?? 1));
  const [draftMinutes, setDraftMinutes] = useState(String(item._engTime?.m ?? 0));

  const [draftAddonToQty, setDraftAddonToQty] = useState<{name: string, price: number} | null>(null);
  const [draftAddonQty, setDraftAddonQty] = useState('');

  const [addingCustom, setAddingCustom] = useState(false);
  const [draftAddonName, setDraftAddonName] = useState('');
  const [draftAddonPrice, setDraftAddonPrice] = useState('');
  const [saveAddonToList, setSaveAddonToList] = useState(false);

  const timeBilled = isTimeBilled(item.name);
  const addonTotal = (item.addons || []).reduce((s: number, a: any) => s + a.price * a.qty, 0);
  const lineTotal = item.price * item.qty + addonTotal;

  const toggleAddon = (addon: { name: string; price: number }) => {
    const current = item.addons || [];
    const existing = current.find((a: any) => a.name === addon.name);

    if (addon.name === "Additional Building/Structure") {
      if (existing) {
        updateServiceAddons(item.id, current.filter((a: any) => a.name !== addon.name));
      } else {
        setDraftAddonToQty(addon);
        setDraftAddonQty('');
        setAddonModalView('qty');
      }
      return;
    }

    if (existing) {
      updateServiceAddons(item.id, current.filter((a: any) => a.name !== addon.name));
    } else {
      updateServiceAddons(item.id, [...current, { name: addon.name, price: addon.price, qty: 1 }]);
    }
  };

  const removeAddonAt = (idx: number) => {
    const current = item.addons || [];
    updateServiceAddons(item.id, current.filter((_: any, i: number) => i !== idx));
  };

  const saveTime = () => {
    const h = parseInt(draftHours) || 0;
    const m = parseInt(draftMinutes) || 0;
    const newPrice = priceByTime(h, m);
    updateEngineerTime(item.id, h, m, newPrice);
    setTimeOpen(false);
  };

  const previewPrice = priceByTime(parseInt(draftHours) || 0, parseInt(draftMinutes) || 0);
  const customAddonNames = new Set(customAddons.map((a) => a.name));

  return (
    <View style={s.cardOuter}>
      <LinearGradient colors={['#2A2E35', '#1D2027']} style={s.cardInner} start={{x:0,y:0}} end={{x:0,y:1}}>
        <View style={s.cardTopRow}>
          <Text style={s.cardName} numberOfLines={2}>{item.name}</Text>
          <View style={s.cardPriceBadge}>
            <Text style={s.cardPriceText}>${lineTotal.toFixed(2)}</Text>
          </View>
        </View>

        {/* Time info for time-billed services */}
        {timeBilled && item._engTime && (
          <Text style={s.timeInfo}>🕒 {item._engTime.h}h {item._engTime.m}m — ${item.price.toFixed(2)}</Text>
        )}

        {/* Action icons row */}
        <View style={s.cardActions}>
          <Text style={s.perUnitText}>${item.price.toFixed(2)} ea</Text>
          <View style={{ flex: 1 }} />
          {timeBilled && (
            <TouchableOpacity
              onPress={() => { setDraftHours(String(item._engTime?.h ?? 1)); setDraftMinutes(String(item._engTime?.m ?? 0)); setTimeOpen(true); }}
              style={s.actionBtn}
              accessibilityRole="button"
              accessibilityLabel={`Edit time for ${item.name}`}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            >
              <LinearGradient colors={['#1B2A3A','#17191E']} style={s.actionBtnInner} start={{x:0,y:0}} end={{x:0,y:1}}>
                <Ionicons name="time-outline" size={16} color="#60A5FA" />
              </LinearGradient>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            onPress={() => { setAddingCustom(false); setAddonModalView('list'); }}
            style={[s.actionBtn, timeBilled && { marginLeft: 8 }]}
            accessibilityRole="button"
            accessibilityLabel={`Add-ons for ${item.name}`}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          >
            <LinearGradient colors={['#1B3A2A','#17191E']} style={s.actionBtnInner} start={{x:0,y:0}} end={{x:0,y:1}}>
              <Ionicons name="add" size={18} color="#4ADE80" />
            </LinearGradient>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => { setDraftNote(item.notes || ''); setNotesOpen(true); }}
            style={[s.actionBtn, { marginLeft: 8 }]}
            accessibilityRole="button"
            accessibilityLabel={`Notes for ${item.name}`}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          >
            <LinearGradient colors={['#17191E','#22262D']} style={s.actionBtnInner} start={{x:0,y:0}} end={{x:0,y:1}}>
              <Ionicons name="create-outline" size={16} color="#8E9BAE" />
            </LinearGradient>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => confirmAction('Delete Service', `Remove "${item.name}" from this ticket?`, () => removeService(item.id))}
            style={[s.actionBtn, { marginLeft: 8 }]}
            accessibilityRole="button"
            accessibilityLabel={`Delete ${item.name}`}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          >
            <LinearGradient colors={['#2A1515','#17191E']} style={s.actionBtnInner} start={{x:0,y:0}} end={{x:0,y:1}}>
              <Ionicons name="trash-outline" size={16} color="#F87171" />
            </LinearGradient>
          </TouchableOpacity>
        </View>

        {/* Active add-ons (tap × to remove any add-on including tarp/custom) */}
        {(item.addons || []).length > 0 && (
          <View style={s.addonTags}>
            {item.addons.map((a: any, idx: number) => (
              <TouchableOpacity
                key={`${a.name}-${idx}`}
                style={s.addonTag}
                activeOpacity={0.7}
                onPress={() => removeAddonAt(idx)}
                accessibilityRole="button"
                accessibilityLabel={`Remove add-on ${a.name}`}
              >
                <Text style={s.addonTagText}>
                  {a.name} {a.qty > 1 ? `(x${a.qty}) ` : ''}+${(a.price * (a.qty || 1)).toFixed(2)}
                </Text>
                <Ionicons name="close-circle" size={14} color="#4ADE80" style={{ marginLeft: 5, opacity: 0.75 }} />
              </TouchableOpacity>
            ))}
          </View>
        )}
        {item.notes ? <Text style={s.notePreview}>📝 {item.notes}</Text> : null}
      </LinearGradient>

      {/* Time Editor Modal */}
      <Modal visible={timeOpen} transparent animationType="fade" onRequestClose={() => setTimeOpen(false)}>
        <View style={s.miniModalBg}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flexShrink: 1, maxHeight: '100%' }}>
            <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
              <LinearGradient colors={['#2A2D35','#181A1F']} style={s.miniModal} start={{x:0,y:0}} end={{x:0,y:1}}>
                <Text style={s.miniModalTitle}>{item.name} — Time</Text>
                <Text style={s.inputLabel}>HOURS</Text>
                <TextInput style={s.textInput} keyboardType="number-pad" returnKeyType="done" value={draftHours} onChangeText={setDraftHours} placeholder="1" placeholderTextColor="#8E9BAE" />
                <Text style={s.inputLabel}>MINUTES</Text>
                <TextInput style={s.textInput} keyboardType="number-pad" returnKeyType="done" value={draftMinutes} onChangeText={setDraftMinutes} placeholder="0" placeholderTextColor="#8E9BAE" />
                <Text style={s.timePreview}>Calculated: ${previewPrice.toFixed(2)}</Text>
                <Text style={s.timePreviewSub}>First 60 min = $100, then $25 per 15 min</Text>
                <TouchableOpacity onPress={() => { Keyboard.dismiss(); saveTime(); }}>
                  <LinearGradient colors={['#60A5FA','#3B82F6']} style={s.miniModalBtn} start={{x:0,y:0}} end={{x:0,y:1}}>
                    <Text style={s.miniModalBtnText}>Save</Text>
                  </LinearGradient>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => { Keyboard.dismiss(); setTimeOpen(false); }} style={s.cancelBtn}>
                  <Text style={s.cancelBtnText}>Cancel</Text>
                </TouchableOpacity>
              </LinearGradient>
            </ScrollView>
          </KeyboardAvoidingView>
        </View>
      </Modal>

      {/* Notes Modal */}
      <Modal visible={notesOpen} transparent animationType="fade" onRequestClose={() => setNotesOpen(false)}>
        <View style={s.miniModalBg}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flexShrink: 1, maxHeight: '100%' }}>
            <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
              <LinearGradient colors={['#2A2D35','#181A1F']} style={s.miniModal} start={{x:0,y:0}} end={{x:0,y:1}}>
                <Text style={s.miniModalTitle}>Notes</Text>
                <TextInput style={s.noteInput} multiline placeholder="Add notes..." placeholderTextColor="#8E9BAE" value={draftNote} onChangeText={setDraftNote} />
                <TouchableOpacity onPress={() => { Keyboard.dismiss(); updateServiceNotes(item.id, draftNote); setNotesOpen(false); }}>
                  <LinearGradient colors={['#E5C87E','#C4A836']} style={s.miniModalBtn} start={{x:0,y:0}} end={{x:0,y:1}}>
                    <Text style={s.miniModalBtnText}>Save</Text>
                  </LinearGradient>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => { Keyboard.dismiss(); setNotesOpen(false); }} style={s.cancelBtn}>
                  <Text style={s.cancelBtnText}>Cancel</Text>
                </TouchableOpacity>
              </LinearGradient>
            </ScrollView>
          </KeyboardAvoidingView>
        </View>
      </Modal>

      {/* Unified Add-ons / Quantity / Tarp Modal (single Modal avoids iOS UIKit modal stacking bugs) */}
      <Modal visible={addonModalView !== null} transparent animationType="slide" presentationStyle="overFullScreen" onRequestClose={() => setAddonModalView(null)}>
        {addonModalView === 'list' && (
          <View style={s.miniModalBg}>
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flexShrink: 1, maxHeight: '85%' }}>
              <LinearGradient colors={['#2A2D35','#181A1F']} style={[s.miniModal, { maxHeight: '100%' }]} start={{x:0,y:0}} end={{x:0,y:1}}>
                <Text style={[s.miniModalTitle, { marginTop: 8 }]}>Add-ons</Text>
                <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
                  {[...addons, ...customAddons].sort((a,b) => a.name.localeCompare(b.name)).map((addon, idx) => {
                    const isSelected = (item.addons || []).some((a: any) => a.name === addon.name);
                    const isCustom = customAddonNames.has(addon.name);
                    return (
                      <View key={`${addon.name}-${idx}`} style={s.addonRow}>
                        <LinearGradient colors={isSelected ? ['#1B3A2A','#17191E'] : ['#252930','#1D2027']} style={s.addonRowInner} start={{x:0,y:0}} end={{x:0,y:1}}>
                          <TouchableOpacity style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }} onPress={() => toggleAddon(addon)} activeOpacity={0.7}>
                            <Text style={[s.addonName, isSelected && { color: '#4ADE80' }]}>{addon.name}</Text>
                            <Text style={s.addonPrice}>+${addon.price.toFixed(2)}</Text>
                            <Ionicons name={isSelected ? 'checkmark-circle' : 'add-circle-outline'} size={22} color={isSelected ? '#4ADE80' : '#8E9BAE'} style={{ marginLeft: 10 }} />
                          </TouchableOpacity>
                          {isCustom && (
                            <TouchableOpacity
                              onPress={() => confirmAction('Delete Custom Add-on', `Remove "${addon.name}" from your saved add-ons list?`, () => removeCustomAddon(addon.name))}
                              style={{ marginLeft: 10, padding: 4 }}
                              activeOpacity={0.7}
                            >
                              <Ionicons name="trash-outline" size={18} color="#F87171" />
                            </TouchableOpacity>
                          )}
                        </LinearGradient>
                      </View>
                    );
                  })}

                  {!addingCustom ? (
                    <>
                      <TouchableOpacity onPress={() => setAddonModalView('tarp')} style={[s.addonRow, { marginTop: 12, borderStyle: 'dashed', borderWidth: 1, borderColor: '#3A404D' }]}>
                        <View style={[s.addonRowInner, { backgroundColor: 'transparent', justifyContent: 'center', borderTopWidth: 0, borderBottomWidth: 0 }]}>
                          <Ionicons name="layers-outline" size={20} color="#60A5FA" />
                          <Text style={[s.addonName, { color: '#60A5FA', textAlign: 'center', marginLeft: 8, flex: 0 }]}>Calculate Tarp Add-on</Text>
                        </View>
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => setAddingCustom(true)} style={[s.addonRow, { marginTop: 8, borderStyle: 'dashed', borderWidth: 1, borderColor: '#3A404D' }]}>
                        <View style={[s.addonRowInner, { backgroundColor: 'transparent', justifyContent: 'center', borderTopWidth: 0, borderBottomWidth: 0 }]}>
                          <Ionicons name="add" size={20} color="#E2C275" />
                          <Text style={[s.addonName, { color: '#E2C275', textAlign: 'center', marginLeft: 8, flex: 0 }]}>Create Custom Add-on</Text>
                        </View>
                      </TouchableOpacity>
                    </>
                  ) : (
                    <View style={{ marginTop: 12, padding: 16, backgroundColor: '#17191E', borderRadius: 14, borderWidth: 1, borderColor: '#3A404D' }}>
                      <TextInput style={[s.textInput, { marginBottom: 12, padding: 12, fontSize: 15 }]} placeholder="Add-on Name" placeholderTextColor="#8E9BAE" value={draftAddonName} onChangeText={setDraftAddonName} />
                      <TextInput style={[s.textInput, { marginBottom: 16, padding: 12, fontSize: 15 }]} placeholder="Price" placeholderTextColor="#8E9BAE" keyboardType="decimal-pad" value={draftAddonPrice} onChangeText={setDraftAddonPrice} />
                      
                      <TouchableOpacity onPress={() => setSaveAddonToList(!saveAddonToList)} style={[s.toggleRow, { marginBottom: 16 }]} activeOpacity={0.7}>
                        <View style={[s.toggleBox, saveAddonToList && s.toggleBoxActive]}>
                          {saveAddonToList && <Ionicons name="checkmark" size={14} color="#4ADE80" />}
                        </View>
                        <Text style={s.toggleLabel}>Save to add-ons list</Text>
                      </TouchableOpacity>

                      <View style={{ flexDirection: 'row', gap: 12 }}>
                        <TouchableOpacity onPress={() => {
                          Keyboard.dismiss();
                          setAddingCustom(false);
                          setDraftAddonName('');
                          setDraftAddonPrice('');
                        }} style={{ flex: 1, padding: 12, alignItems: 'center', borderRadius: 12, backgroundColor: '#2A2E35' }}>
                          <Text style={{ color: '#8E9BAE', fontWeight: '700' }}>Cancel</Text>
                        </TouchableOpacity>
                        <TouchableOpacity onPress={() => {
                          const p = parseFloat(draftAddonPrice);
                          if (!draftAddonName.trim() || isNaN(p) || p <= 0) {
                            Alert.alert('Missing Info', 'Enter an add-on name and a price greater than $0.');
                            return;
                          }
                          Keyboard.dismiss();
                          const newAddon = { name: draftAddonName.trim(), price: p };
                          const current = item.addons || [];
                          updateServiceAddons(item.id, [...current, { name: newAddon.name, price: newAddon.price, qty: 1 }]);
                          if (saveAddonToList) addCustomAddon(newAddon.name, newAddon.price);
                          setAddingCustom(false);
                          setDraftAddonName('');
                          setDraftAddonPrice('');
                          setSaveAddonToList(false);
                        }} style={{ flex: 1, padding: 12, alignItems: 'center', borderRadius: 12, backgroundColor: '#E5C87E' }}>
                          <Text style={{ color: '#2A240A', fontWeight: '700' }}>Add</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}
                </ScrollView>
                <TouchableOpacity onPress={() => { Keyboard.dismiss(); setAddonModalView(null); }} style={[s.cancelBtn, { marginHorizontal: 16, marginBottom: 4 }]}>
                  <Text style={s.cancelBtnText}>Close</Text>
                </TouchableOpacity>
              </LinearGradient>
            </KeyboardAvoidingView>
          </View>
        )}

        {addonModalView === 'qty' && (
          <View style={s.miniModalBg}>
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flexShrink: 1, maxHeight: '100%' }}>
              <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
                <LinearGradient colors={['#2A2D35','#181A1F']} style={s.miniModal} start={{x:0,y:0}} end={{x:0,y:1}}>
                  <Text style={s.miniModalTitle}>{draftAddonToQty?.name} — Quantity</Text>
                  <Text style={s.inputLabel}>QUANTITY</Text>
                  <TextInput style={s.textInput} keyboardType="number-pad" returnKeyType="done" value={draftAddonQty} onChangeText={setDraftAddonQty} placeholder="Number of structures" placeholderTextColor="#8E9BAE" />
                  <TouchableOpacity onPress={() => {
                    const q = parseInt(draftAddonQty);
                    if (!draftAddonToQty || isNaN(q) || q <= 0) {
                      Alert.alert('Invalid Quantity', 'Enter a quantity of 1 or more.');
                      return;
                    }
                    Keyboard.dismiss();
                    const current = item.addons || [];
                    updateServiceAddons(item.id, [...current, { name: draftAddonToQty.name, price: draftAddonToQty.price, qty: q }]);
                    setAddonModalView('list');
                  }}>
                    <LinearGradient colors={['#60A5FA','#3B82F6']} style={s.miniModalBtn} start={{x:0,y:0}} end={{x:0,y:1}}>
                      <Text style={s.miniModalBtnText}>Save</Text>
                    </LinearGradient>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => { Keyboard.dismiss(); setAddonModalView('list'); }} style={s.cancelBtn}>
                    <Text style={s.cancelBtnText}>Back</Text>
                  </TouchableOpacity>
                </LinearGradient>
              </ScrollView>
            </KeyboardAvoidingView>
          </View>
        )}

        {addonModalView === 'tarp' && (
          <View style={s.modalOverlay}>
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ width: '100%', flexShrink: 1, maxHeight: '100%' }}>
              <LinearGradient colors={['#2A2D35', '#181A1F']} style={s.modalSheet} start={{x:0,y:0}} end={{x:0,y:1}}>
                <Text style={[s.sheetTitle, { marginTop: 28 }]}>Calculate Tarp Add-on</Text>
                <TarpModal
                  onClose={() => setAddonModalView(null)}
                  onSaveAddon={(name, price) => {
                    const current = item.addons || [];
                    updateServiceAddons(item.id, [...current, { name, price, qty: 1 }]);
                  }}
                />
                <TouchableOpacity onPress={() => { Keyboard.dismiss(); setAddonModalView('list'); }} style={[s.cancelBtn, { marginHorizontal: 28, marginBottom: 8 }]}>
                  <Text style={s.cancelBtnText}>Back to Add-ons</Text>
                </TouchableOpacity>
              </LinearGradient>
            </KeyboardAvoidingView>
          </View>
        )}
      </Modal>
    </View>
  );
}

// ─── Expanding FAB ───
function ExpandingFab({ onOption }: { onOption: (v: string) => void }) {
  const [open, setOpen] = useState(false);

  const options = [
    { key: 'expense', label: 'Add Expense', icon: 'cash-outline', colors: ['#2A1515','#17191E'] as [string,string], textColor: '#F87171' },
    { key: 'custom', label: 'Custom Service', icon: 'build-outline', colors: ['#17191E','#22262D'] as [string,string], textColor: '#8E9BAE' },
    { key: 'tarp', label: 'Add Tarp', icon: 'layers-outline', colors: ['#1B2A3A','#17191E'] as [string,string], textColor: '#60A5FA' },
    { key: 'catalog', label: 'Add Service', icon: 'clipboard-outline', colors: ['#1B3A2A','#17191E'] as [string,string], textColor: '#4ADE80' },
  ];

  return (
    <>
      {open && (
        <TouchableOpacity style={s.fabBackdrop} activeOpacity={1} onPress={() => setOpen(false)} />
      )}

      <View style={s.fabContainer}>
        {/* Option pills stacked above FAB */}
        {open && (
          <View style={s.fabOptionsCol}>
            {options.map((opt) => (
              <TouchableOpacity
                key={opt.key}
                activeOpacity={0.85}
                onPress={() => { setOpen(false); onOption(opt.key); }}
                accessibilityRole="button"
                accessibilityLabel={opt.label}
              >
                <LinearGradient colors={opt.colors} style={s.fabOptionInner} start={{x:0,y:0}} end={{x:0,y:1}}>
                  <Ionicons name={opt.icon as any} size={18} color={opt.textColor} style={{ marginRight: 10 }} />
                  <Text style={[s.fabOptionText, { color: opt.textColor }]}>{opt.label}</Text>
                </LinearGradient>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {/* Main FAB */}
        <TouchableOpacity
          style={s.fabWrap}
          onPress={() => setOpen(!open)}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel={open ? 'Close add menu' : 'Add to ticket'}
          accessibilityState={{ expanded: open }}
        >
          <LinearGradient colors={open ? ['#555D6A','#3A404D'] : ['#E5C87E','#C4A836']} style={s.fabInner} start={{x:0,y:0}} end={{x:0,y:1}}>
            <Ionicons name={open ? 'close' : 'add'} size={28} color={open ? '#FFF' : '#2A240A'} />
          </LinearGradient>
        </TouchableOpacity>
      </View>
    </>
  );
}

export default function TicketScreen() {
  const store = useAppStore();
  const { 
    currentDate, setCurrentDate, goToPrevDay, goToNextDay, getCurrentDay, 
    addService, addExpense, removeExpense, setOdo, 
    favorites, toggleFavorite, customServices, addCustomService, removeCustomService
  } = store;
  const dayData = getCurrentDay();
  const { ticketItems, expenses, odoStart, odoEnd } = dayData;

  const [realToday, setRealToday] = useState(todayStr());
  const [modalVisible, setModalVisible] = useState(false);
  const [modalView, setModalView] = useState<'catalog' | 'tarp' | 'custom' | 'expense'>('catalog');
  const [customName, setCustomName] = useState('');
  const [customPrice, setCustomPrice] = useState('');
  const [saveToList, setSaveToList] = useState(false);
  const [expName, setExpName] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [milesModalOpen, setMilesModalOpen] = useState(false);
  const [draftOdoStart, setDraftOdoStart] = useState('');
  const [draftOdoEnd, setDraftOdoEnd] = useState('');
  const [apkBannerDismissed, setApkBannerDismissed] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const showApkBanner =
    Platform.OS === 'android' &&
    !ScopeOverlay.isAvailable() &&
    !!ANDROID_LATEST_APK_URL &&
    !apkBannerDismissed;

  // Auto-advance to new day if app stayed open in background past midnight
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        const now = todayStr();
        if (now !== realToday) {
          if (useAppStore.getState().currentDate === realToday) {
            setCurrentDate(now);
          }
          setRealToday(now);
        }
      }
    });
    return () => sub.remove();
  }, [realToday, setCurrentDate]);

  const isToday = currentDate === realToday;

  const totalEarnings = ticketItems.reduce((sum, item) => {
    const addonTotal = (item.addons || []).reduce((s, a) => s + a.price * a.qty, 0);
    return sum + item.price * item.qty + addonTotal;
  }, 0);
  const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);
  const net = totalEarnings - totalExpenses;
  const totalAddons = ticketItems.reduce((sum, item) => sum + (item.addons || []).length, 0);
  const milesDriven = odoEnd > odoStart ? odoEnd - odoStart : 0;
  const avgPerClaim = ticketItems.length > 0 ? totalEarnings / ticketItems.length : 0;

  const viewShotRef = useRef<ViewShot>(null);

  const handleShare = async () => {
    if (sharing) return;
    if (Platform.OS === 'web') {
      Alert.alert('Mobile Only', 'Image sharing is available on the iOS and Android app. Use Export CSV Report on web.');
      return;
    }
    setSharing(true);
    try {
      const available = await Sharing.isAvailableAsync();
      if (!available) {
        Alert.alert('Sharing Unavailable', 'Sharing is not available on this device.');
        return;
      }
      const uri = await viewShotRef.current?.capture?.();
      if (!uri) {
        Alert.alert('Share Error', 'Could not create the report image. Try again.');
        return;
      }
      await Sharing.shareAsync(uri, { UTI: 'public.jpeg', mimeType: 'image/jpeg', dialogTitle: 'Share Daily Report' });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Could not share the report.';
      Alert.alert('Share Error', message);
    } finally {
      setSharing(false);
    }
  };

  const handleExportCSV = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      let csv = `Seeker Companion Daily Report\n`;
      csv += `Date,${csvEscape(currentDate)}\n\n`;

      csv += `SERVICES\n`;
      csv += `Name,Price,Qty,Line Total,Add-ons,Notes\n`;
      ticketItems.forEach(item => {
        const addonStr = (item.addons || []).map(a => `${a.name} (x${a.qty}: $${(a.price*a.qty).toFixed(2)})`).join(' | ');
        const total = item.price * item.qty + (item.addons || []).reduce((s, a) => s + a.price * a.qty, 0);
        csv += `${csvEscape(item.name)},$${item.price.toFixed(2)},${item.qty},$${total.toFixed(2)},${csvEscape(addonStr)},${csvEscape(item.notes || '')}\n`;
      });
      csv += `Total Earnings,$${totalEarnings.toFixed(2)}\n\n`;

      csv += `EXPENSES\n`;
      csv += `Description,Amount\n`;
      expenses.forEach(exp => {
        csv += `${csvEscape(exp.name)},$${exp.amount.toFixed(2)}\n`;
      });
      csv += `Total Expenses,$${totalExpenses.toFixed(2)}\n\n`;

      csv += `MILEAGE\n`;
      csv += `Odometer Start,Odometer End,Total Miles\n`;
      csv += `${odoStart},${odoEnd},${milesDriven}\n`;

      const filename = `Seeker_Companion_Report_${currentDate}.csv`;

      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        return;
      }

      const filePath = `${FileSystem.documentDirectory}${filename}`;
      await FileSystem.writeAsStringAsync(filePath, csv, { encoding: FileSystem.EncodingType.UTF8 });

      await Sharing.shareAsync(filePath, {
        mimeType: 'text/csv',
        dialogTitle: `Export Daily Report ${currentDate}`,
        UTI: 'public.comma-separated-values-text'
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to export report.';
      Alert.alert('Export Error', message);
    } finally {
      setExporting(false);
    }
  };

  const openModal = (view: string) => {
    setModalView(view as any);
    setModalVisible(true);
  };
  const closeModal = () => {
    Keyboard.dismiss();
    setModalVisible(false);
  };

  // Merge built-in services + user custom services, favorites first
  const customServiceNames = new Set(customServices.map((c) => c.name));
  const allServices = [...services, ...customServices].sort((a, b) => {
    const af = favorites.includes(a.name);
    const bf = favorites.includes(b.name);
    if (af !== bf) return af ? -1 : 1;
    return a.name.localeCompare(b.name);
  });

  const submitCustom = () => {
    const p = parseFloat(customPrice);
    if (!customName.trim() || isNaN(p) || p <= 0) {
      Alert.alert('Missing Info', 'Enter a service name and a price greater than $0.');
      return;
    }
    addService(customName.trim(), p);
    if (saveToList) addCustomService(customName.trim(), p);
    setCustomName(''); setCustomPrice(''); setSaveToList(false); closeModal();
  };
  const submitExpense = () => {
    const a = parseFloat(expAmount);
    if (!expName.trim() || isNaN(a) || a <= 0) {
      Alert.alert('Missing Info', 'Enter an expense description and an amount greater than $0.');
      return;
    }
    addExpense(expName.trim(), a);
    setExpName(''); setExpAmount(''); closeModal();
  };

  return (
    <SafeAreaView style={s.container} edges={['top', 'left', 'right']}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, paddingBottom: 200 }}>
        {/* Android-only APK Upgrade Banner (shown ONLY on older Android APKs; never on iOS/Web) */}
        {showApkBanner && (
          <View style={s.apkBannerWrap}>
            <LinearGradient colors={['#2B2312', '#1B1E25']} style={s.apkBannerInner} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
                <Ionicons name="sparkles" size={15} color="#E2C275" style={{ marginRight: 7 }} />
                <Text style={s.apkBannerTitle}>New Android Update ({ANDROID_LATEST_VERSION})</Text>
                <TouchableOpacity
                  onPress={() => setApkBannerDismissed(true)}
                  style={{ marginLeft: 'auto', padding: 2 }}
                  accessibilityRole="button"
                  accessibilityLabel="Dismiss Android update banner"
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="close" size={16} color="#8E9BAE" />
                </TouchableOpacity>
              </View>
              <Text style={s.apkBannerDesc}>
                Update your APK to get the new Floating Scope HUD with Hold-to-Talk voice dictation over other apps.
              </Text>
              <TouchableOpacity
                onPress={() => Linking.openURL(ANDROID_LATEST_APK_URL)}
                activeOpacity={0.85}
                style={{ marginTop: 10 }}
              >
                <LinearGradient colors={['#FFEEB5', '#C4A836']} style={s.apkBannerBtn} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}>
                  <Ionicons name="download-outline" size={15} color="#2A240A" style={{ marginRight: 6 }} />
                  <Text style={s.apkBannerBtnText}>Download Updated APK</Text>
                </LinearGradient>
              </TouchableOpacity>
            </LinearGradient>
          </View>
        )}

        <ViewShot ref={viewShotRef} options={{ format: 'jpg', quality: 0.9 }} style={{ backgroundColor: '#13151A', paddingBottom: 20 }}>
      {/* Header with Date Nav */}
      <View style={s.header}>
        <PrivacyDataButton />
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={s.headerLabel} accessibilityRole="header">{isToday ? "Today's Earnings" : 'Viewing'}</Text>
          <View style={s.dateNav}>
            <TouchableOpacity onPress={goToPrevDay} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel="Previous day" hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
              <LinearGradient colors={['#2B2F38','#1D2027']} style={s.dateArrow} start={{x:0,y:0}} end={{x:0,y:1}}>
                <Ionicons name="chevron-back" size={18} color="#E2C275" />
              </LinearGradient>
            </TouchableOpacity>
            <TouchableOpacity
              style={{ alignItems: 'center', marginHorizontal: 12 }}
              disabled={isToday}
              onPress={() => setCurrentDate(realToday)}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={isToday ? 'Today' : 'Jump to today'}
              accessibilityState={{ disabled: isToday }}
            >
              <Text style={s.headerDate}>
                {new Date(currentDate + 'T12:00:00').toLocaleDateString(undefined, { month: '2-digit', day: '2-digit', year: '2-digit' })}
              </Text>
              <Text style={s.headerSub}>
                {new Date(currentDate + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long' }).toUpperCase()}{isToday ? ' · TODAY' : ''}
              </Text>
              {!isToday && (
                <View style={s.todayPill}>
                  <Text style={s.todayPillText}>Jump to Today</Text>
                </View>
              )}
            </TouchableOpacity>
            <TouchableOpacity onPress={goToNextDay} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel="Next day" hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
              <LinearGradient colors={['#2B2F38','#1D2027']} style={s.dateArrow} start={{x:0,y:0}} end={{x:0,y:1}}>
                <Ionicons name="chevron-forward" size={18} color="#E2C275" />
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </View>
        <TouchableOpacity
          onPress={() => { void handleShare(); }}
          activeOpacity={0.7}
          disabled={sharing}
          accessibilityRole="button"
          accessibilityLabel="Share daily report"
          accessibilityState={{ busy: sharing, disabled: sharing }}
        >
          <LinearGradient colors={['#2B2F38','#1D2027']} style={s.dateArrow} start={{x:0,y:0}} end={{x:0,y:1}}>
            {sharing ? <ActivityIndicator color="#E2C275" size="small" /> : <Ionicons name="share-outline" size={18} color="#E2C275" />}
          </LinearGradient>
        </TouchableOpacity>
      </View>

      <View style={{ flex: 1 }}>
        {/* Earnings Summary */}
        <View style={s.summaryWrap}>
          <LinearGradient colors={['#17191E', '#22262D']} style={s.summaryInner} start={{x:0,y:0}} end={{x:0,y:1}}>
            <View style={s.sumRow}><Text style={s.sumLabel}>Total Earnings:</Text><Text style={s.sumValueGold}>${totalEarnings.toFixed(2)}</Text></View>
            <View style={s.sumRow}><Text style={s.sumLabel}>Total Expenses:</Text><Text style={s.sumValueRed}>${totalExpenses.toFixed(2)}</Text></View>
            <View style={[s.sumRow, s.sumRowLast]}>
              <Text style={s.netLabel}>Net:</Text>
              <Text style={s.netValue}>${net.toFixed(2)}</Text>
            </View>
          </LinearGradient>
        </View>

        {ticketItems.length === 0 && expenses.length === 0 && (
          <View style={s.emptyState} accessibilityRole="text">
            <Ionicons name="document-text-outline" size={36} color="#8E9BAE" />
            <Text style={s.emptyTitle} maxFontSizeMultiplier={1.6}>No activity for this day</Text>
            <Text style={s.emptyBody} maxFontSizeMultiplier={1.8}>
              Tap the gold + button to add a service, tarp, custom line, or expense.
            </Text>
          </View>
        )}

        {/* Services */}
        {ticketItems.length > 0 && (
          <>
            <Text style={s.sectionLabel}>SERVICES</Text>
            {ticketItems.map((item) => <ServiceCard key={item.id} item={item} />)}
          </>
        )}

        {/* Expenses */}
        {expenses.length > 0 && (
          <>
            <Text style={s.sectionLabel}>EXPENSES</Text>
            {expenses.map((exp) => (
              <View key={exp.id} style={s.cardOuter}>
                <LinearGradient colors={['#2A2020','#1D2027']} style={s.expenseCard} start={{x:0,y:0}} end={{x:0,y:1}}>
                  <Text style={[s.expenseName, { flex: 1, marginRight: 12 }]} numberOfLines={2}>{exp.name}</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <Text style={s.expenseAmount}>-${exp.amount.toFixed(2)}</Text>
                    <TouchableOpacity
                      onPress={() => confirmAction('Delete Expense', `Remove "${exp.name}" ($${exp.amount.toFixed(2)})?`, () => removeExpense(exp.id))}
                      accessibilityRole="button"
                      accessibilityLabel={`Delete expense ${exp.name}`}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Ionicons name="close-circle" size={20} color="#F87171" />
                    </TouchableOpacity>
                  </View>
                </LinearGradient>
              </View>
            ))}
          </>
        )}

        {/* Daily Summary */}
        <Text style={s.sectionLabel}>DAILY SUMMARY</Text>
        <View style={s.summaryCardWrap}>
          <LinearGradient colors={['#2A2E35', '#1D2027']} style={s.summaryCard} start={{x:0,y:0}} end={{x:0,y:1}}>
            <View style={s.scRow}><Text style={s.scLabel}>Jobs</Text><Text style={s.scValue}>{ticketItems.length}</Text></View>
            <View style={s.scRow}><Text style={s.scLabel}>Services</Text><Text style={s.scValue}>{ticketItems.reduce((sm,i)=>sm+i.qty,0)}</Text></View>
            <View style={s.scRow}><Text style={s.scLabel}>Add-ons</Text><Text style={s.scValue}>{totalAddons}</Text></View>
            <View style={s.scRow}>
              <Text style={s.scLabel}>Miles Driven</Text>
              <TouchableOpacity
                onPress={() => { setDraftOdoStart(odoStart > 0 ? String(odoStart) : ''); setDraftOdoEnd(odoEnd > 0 ? String(odoEnd) : ''); setMilesModalOpen(true); }}
                accessibilityRole="button"
                accessibilityLabel="Edit miles"
              >
                <LinearGradient colors={['#17191E','#22262D']} style={s.editMilesBtn} start={{x:0,y:0}} end={{x:0,y:1}}>
                  <Text style={s.editMilesText}>Edit Miles</Text>
                </LinearGradient>
              </TouchableOpacity>
              <Text style={s.scValue}>{milesDriven}</Text>
            </View>
            <View style={[s.scRow, { borderBottomWidth: 0 }]}><Text style={s.scLabelBold}>Avg Earning Per Claim</Text><Text style={s.scValueGold}>${avgPerClaim.toFixed(2)}</Text></View>
          </LinearGradient>
        </View>
      </View>
      </ViewShot>

      {/* Export Report Section */}
      <View style={{ paddingHorizontal: 24, paddingBottom: 24 }}>
        <TouchableOpacity
          onPress={() => { void handleExportCSV(); }}
          activeOpacity={0.85}
          style={{ marginBottom: 20 }}
          disabled={exporting}
          accessibilityRole="button"
          accessibilityLabel="Export CSV report"
          accessibilityState={{ busy: exporting, disabled: exporting }}
        >
          <LinearGradient colors={['#FFEEB5', '#C4A836']} style={s.exportBtnInner} start={{x:0,y:0}} end={{x:0,y:1}}>
            {exporting ? (
              <ActivityIndicator color="#2A240A" style={{ marginRight: 8 }} />
            ) : (
              <Ionicons name="document-text-outline" size={20} color="#2A240A" style={{ marginRight: 8 }} />
            )}
            <Text style={s.exportBtnText} maxFontSizeMultiplier={1.4}>{exporting ? 'Exporting…' : 'Export CSV Report'}</Text>
          </LinearGradient>
        </TouchableOpacity>
      </View>

      </ScrollView>

      {/* Expanding FAB */}
      <ExpandingFab onOption={openModal} />

      {/* ── Tarp Modal (separate) ── */}
      <Modal visible={modalVisible && modalView === 'tarp'} animationType="slide" transparent presentationStyle="overFullScreen" onRequestClose={closeModal}>
        <View style={s.modalOverlay}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ width: '100%', flexShrink: 1, maxHeight: '100%' }}>
            <LinearGradient colors={['#2A2D35', '#181A1F']} style={s.modalSheet} start={{x:0,y:0}} end={{x:0,y:1}}>
              <Text style={[s.sheetTitle, { marginTop: 28 }]}>Add Tarp</Text>
              <TarpModal onClose={closeModal} />
              <TouchableOpacity onPress={closeModal} style={[s.cancelBtn, { marginHorizontal: 28, marginBottom: 8 }]}>
                <Text style={s.cancelBtnText}>Close</Text>
              </TouchableOpacity>
            </LinearGradient>
          </KeyboardAvoidingView>
        </View>
      </Modal>

      {/* ── Other Modals ── */}
      <Modal visible={modalVisible && modalView !== 'tarp'} animationType="slide" transparent presentationStyle="overFullScreen" onRequestClose={closeModal}>
        <View style={s.modalOverlay}>
          {modalView === 'catalog' ? (
            <LinearGradient colors={['#2A2D35', '#181A1F']} style={s.modalSheet} start={{x:0,y:0}} end={{x:0,y:1}}>
              <Text style={[s.sheetTitle, { marginTop: 28 }]}>Add Service</Text>
              <ScrollView contentContainerStyle={{ paddingBottom: 40, paddingHorizontal: 24 }}>
                {allServices.map((svc, idx) => {
                  const isFav = favorites.includes(svc.name);
                  const isCustom = customServiceNames.has(svc.name);
                  return (
                    <View key={`${svc.name}-${idx}`} style={s.svcOuter}>
                      <LinearGradient colors={['#252930', '#1D2027']} style={s.svcInner} start={{x:0,y:0}} end={{x:0,y:1}}>
                        <TouchableOpacity
                          onPress={() => toggleFavorite(svc.name)}
                          style={s.starBtn}
                          activeOpacity={0.6}
                          accessibilityRole="button"
                          accessibilityLabel={isFav ? `Remove ${svc.name} from favorites` : `Favorite ${svc.name}`}
                          accessibilityState={{ selected: isFav }}
                        >
                          <Ionicons name={isFav ? 'star' : 'star-outline'} size={20} color={isFav ? '#E2C275' : '#3A404D'} />
                        </TouchableOpacity>
                        <TouchableOpacity style={{ flex: 1, marginRight: 10 }} onPress={() => { addService(svc.name, svc.price); closeModal(); }} activeOpacity={0.7}>
                          <Text style={s.svcName}>{svc.name}</Text>
                        </TouchableOpacity>
                        <View style={s.svcPriceBadge}><Text style={s.svcPrice}>${svc.price.toFixed(2)}</Text></View>
                        {isCustom && (
                          <TouchableOpacity
                            onPress={() => confirmAction('Delete Custom Service', `Remove "${svc.name}" from your saved service list?`, () => removeCustomService(svc.name))}
                            style={{ marginLeft: 10, padding: 4 }}
                            activeOpacity={0.7}
                          >
                            <Ionicons name="trash-outline" size={18} color="#F87171" />
                          </TouchableOpacity>
                        )}
                      </LinearGradient>
                    </View>
                  );
                })}
              </ScrollView>
              <TouchableOpacity onPress={closeModal} style={[s.cancelBtn, { marginHorizontal: 28, marginBottom: 8 }]}>
                <Text style={s.cancelBtnText}>Close</Text>
              </TouchableOpacity>
            </LinearGradient>
          ) : (
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ width: '100%', flexShrink: 1, maxHeight: '100%' }}>
              <LinearGradient colors={['#2A2D35', '#181A1F']} style={s.modalSheet} start={{x:0,y:0}} end={{x:0,y:1}}>

                {modalView === 'custom' ? (
                  <ScrollView contentContainerStyle={{ paddingHorizontal: 28, paddingBottom: 40, paddingTop: 28 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
                    <Text style={s.sheetTitle}>Custom Service</Text>
                    <Text style={s.inputLabel}>SERVICE NAME</Text>
                    <TextInput style={s.textInput} placeholder="e.g. Special Repair" placeholderTextColor="#8E9BAE" value={customName} onChangeText={setCustomName} />
                    <Text style={s.inputLabel}>PRICE</Text>
                    <TextInput style={s.textInput} placeholder="e.g. 150.00" placeholderTextColor="#8E9BAE" keyboardType="decimal-pad" returnKeyType="done" value={customPrice} onChangeText={setCustomPrice} />

                    {/* Save to list toggle */}
                    <TouchableOpacity onPress={() => setSaveToList(!saveToList)} style={s.toggleRow} activeOpacity={0.7}>
                      <View style={[s.toggleBox, saveToList && s.toggleBoxActive]}>
                        {saveToList && <Ionicons name="checkmark" size={14} color="#4ADE80" />}
                      </View>
                      <Text style={s.toggleLabel}>Save to service list for future use</Text>
                    </TouchableOpacity>

                    <TouchableOpacity onPress={submitCustom} activeOpacity={0.85}>
                      <LinearGradient colors={['#E5C87E','#C4A836']} style={s.submitBtn} start={{x:0,y:0}} end={{x:0,y:1}}>
                        <Text style={s.submitBtnText}>Add to Ticket</Text>
                      </LinearGradient>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={closeModal} style={s.cancelBtn}>
                      <Text style={s.cancelBtnText}>Cancel</Text>
                    </TouchableOpacity>
                  </ScrollView>
                ) : (
                  <ScrollView contentContainerStyle={{ paddingHorizontal: 28, paddingBottom: 40, paddingTop: 28 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
                    <Text style={s.sheetTitle}>Add Expense</Text>
                    <Text style={s.inputLabel}>DESCRIPTION</Text>
                    <TextInput style={s.textInput} placeholder="e.g. Gas" placeholderTextColor="#8E9BAE" value={expName} onChangeText={setExpName} />
                    <Text style={s.inputLabel}>AMOUNT</Text>
                    <TextInput style={s.textInput} placeholder="e.g. 45.00" placeholderTextColor="#8E9BAE" keyboardType="decimal-pad" returnKeyType="done" value={expAmount} onChangeText={setExpAmount} />
                    <TouchableOpacity onPress={submitExpense} activeOpacity={0.85}>
                      <LinearGradient colors={['#F87171','#C53030']} style={s.submitBtn} start={{x:0,y:0}} end={{x:0,y:1}}>
                        <Text style={s.submitBtnText}>Add Expense</Text>
                      </LinearGradient>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={closeModal} style={s.cancelBtn}>
                      <Text style={s.cancelBtnText}>Cancel</Text>
                    </TouchableOpacity>
                  </ScrollView>
                )}
              </LinearGradient>
            </KeyboardAvoidingView>
          )}
        </View>
      </Modal>

      {/* Miles Modal */}
      <Modal visible={milesModalOpen} transparent animationType="fade" onRequestClose={() => setMilesModalOpen(false)}>
        <View style={s.miniModalBg}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flexShrink: 1, maxHeight: '100%' }}>
            <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
              <LinearGradient colors={['#2A2D35','#181A1F']} style={s.miniModal} start={{x:0,y:0}} end={{x:0,y:1}}>
                <Text style={s.miniModalTitle}>Odometer</Text>
                <Text style={s.inputLabel}>START</Text>
                <TextInput style={s.textInput} placeholder="e.g. 45000" placeholderTextColor="#8E9BAE" keyboardType="number-pad" returnKeyType="done" value={draftOdoStart} onChangeText={setDraftOdoStart} />
                <Text style={s.inputLabel}>END</Text>
                <TextInput style={s.textInput} placeholder="e.g. 45120" placeholderTextColor="#8E9BAE" keyboardType="number-pad" returnKeyType="done" value={draftOdoEnd} onChangeText={setDraftOdoEnd} />
                <TouchableOpacity onPress={() => {
                  const startVal = parseInt(draftOdoStart) || 0;
                  const endVal = parseInt(draftOdoEnd) || 0;
                  if (endVal > 0 && endVal < startVal) {
                    Alert.alert('Check Odometer', 'Ending odometer reading is less than the starting reading.');
                    return;
                  }
                  Keyboard.dismiss();
                  setOdo(startVal, endVal);
                  setMilesModalOpen(false);
                }}>
                  <LinearGradient colors={['#E5C87E','#C4A836']} style={s.submitBtn} start={{x:0,y:0}} end={{x:0,y:1}}>
                    <Text style={s.submitBtnText}>Save</Text>
                  </LinearGradient>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => { Keyboard.dismiss(); setMilesModalOpen(false); }} style={s.cancelBtn}>
                  <Text style={s.cancelBtnText}>Cancel</Text>
                </TouchableOpacity>
              </LinearGradient>
            </ScrollView>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#13151A' },
  header: { paddingHorizontal: 24, paddingTop: 20, paddingBottom: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  headerLabel: { color: '#8E9BAE', fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1.5, marginBottom: 8, textAlign: 'center' },
  dateNav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  dateArrow: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', borderTopWidth: 1, borderTopColor: '#3A404D', borderBottomWidth: 1, borderBottomColor: '#0E1013' },
  headerDate: { color: '#FFFFFF', fontSize: 22, fontWeight: '800', letterSpacing: -0.5, textAlign: 'center' },
  headerSub: { color: '#8E9BAE', fontSize: 11, fontWeight: '700', letterSpacing: 1, marginTop: 2, textAlign: 'center' },
  todayPill: { marginTop: 6, backgroundColor: '#292313', borderWidth: 1, borderColor: '#5A491E', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 10 },
  todayPillText: { color: '#E2C275', fontSize: 10, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase' },
  list: { flex: 1 },

  // Summary
  summaryWrap: { marginHorizontal: 24, borderRadius: 24, marginBottom: 20, shadowColor: '#000', shadowOffset: {width:0,height:6}, shadowOpacity: 0.3, shadowRadius: 10, elevation: 4 },
  summaryInner: { borderRadius: 24, padding: 24, borderTopWidth: 1, borderTopColor: '#0E1013', borderBottomWidth: 1, borderBottomColor: '#303540' },
  sumRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  sumRowLast: { marginBottom: 0, marginTop: 6, paddingTop: 14, borderTopWidth: 1, borderTopColor: '#2A2E35' },
  sumLabel: { color: '#8E9BAE', fontSize: 15, fontWeight: '600' },
  sumValueGold: { color: '#E2C275', fontSize: 18, fontWeight: '800' },
  sumValueRed: { color: '#F87171', fontSize: 16, fontWeight: '700' },
  netLabel: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' },
  netValue: { color: '#E2C275', fontSize: 24, fontWeight: '900', letterSpacing: -0.5 },

  sectionLabel: { color: '#A0ADC0', fontSize: 12, fontWeight: '800', letterSpacing: 2, paddingHorizontal: 28, marginTop: 24, marginBottom: 16 },

  // Service Cards
  cardOuter: { marginHorizontal: 24, marginBottom: 14, borderRadius: 20, shadowColor: '#000', shadowOffset: {width:0,height:4}, shadowOpacity: 0.2, shadowRadius: 8, elevation: 3 },
  cardInner: { padding: 16, borderRadius: 20, borderTopWidth: 1, borderTopColor: '#3A404D', borderBottomWidth: 1, borderBottomColor: '#0E1013' },
  cardTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  cardName: { color: '#FFFFFF', fontSize: 17, fontWeight: '700', flex: 1, marginRight: 12 },
  cardPriceBadge: { backgroundColor: '#13151A', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, borderTopWidth: 1, borderTopColor: '#0E1013', borderBottomWidth: 1, borderBottomColor: '#2A2E35' },
  cardPriceText: { color: '#E2C275', fontWeight: '800', fontSize: 15 },
  cardActions: { flexDirection: 'row', alignItems: 'center' },
  perUnitText: { color: '#A0ADC0', fontSize: 13, fontWeight: '600' },
  actionBtn: { borderRadius: 10 },
  actionBtnInner: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', borderTopWidth: 1, borderTopColor: '#0E1013', borderBottomWidth: 1, borderBottomColor: '#303540' },
  addonTags: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 12, gap: 8 },
  addonTag: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1B3A2A', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, borderWidth: 1, borderColor: '#2A5A3A', maxWidth: '100%' },
  addonTagText: { color: '#4ADE80', fontSize: 12, fontWeight: '700', flexShrink: 1 },
  notePreview: { color: '#8E9BAE', fontSize: 13, marginTop: 10, fontStyle: 'italic' },
  timeInfo: { color: '#60A5FA', fontSize: 13, fontWeight: '600', marginBottom: 8 },
  timePreview: { color: '#60A5FA', fontSize: 18, fontWeight: '800', textAlign: 'center', marginBottom: 4 },
  timePreviewSub: { color: '#A0ADC0', fontSize: 12, fontWeight: '600', textAlign: 'center', marginBottom: 20 },

  // Expense
  expenseCard: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderRadius: 20, borderTopWidth: 1, borderTopColor: '#3A2020', borderBottomWidth: 1, borderBottomColor: '#0E1013' },
  expenseName: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  expenseAmount: { color: '#F87171', fontSize: 17, fontWeight: '800' },

  // Daily Summary
  summaryCardWrap: { marginHorizontal: 24, borderRadius: 24, shadowColor:'#000', shadowOffset:{width:0,height:6}, shadowOpacity:0.2, shadowRadius:10, elevation: 3, marginBottom: 40 },
  summaryCard: { borderRadius: 24, padding: 6, borderTopWidth: 1, borderTopColor: '#3A404D', borderBottomWidth: 1, borderBottomColor: '#0E1013' },
  scRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 20, borderBottomWidth: 1, borderBottomColor: '#22262D' },
  scLabel: { color: '#A0ADC0', fontSize: 13, fontWeight: '600' },
  scLabelBold: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  scValue: { color: '#FFFFFF', fontSize: 17, fontWeight: '800' },
  scValueGold: { color: '#E2C275', fontSize: 18, fontWeight: '900' },
  editMilesBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10, borderTopWidth: 1, borderTopColor: '#0E1013', borderBottomWidth: 1, borderBottomColor: '#303540', marginRight: 12 },
  editMilesText: { color: '#8E9BAE', fontSize: 12, fontWeight: '700' },

  // FAB
  fabBackdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(10,11,14,0.6)', zIndex: 50 },
  fabContainer: { position: 'absolute', bottom: Platform.OS === 'ios' ? 120 : 108, right: 24, zIndex: 60, alignItems: 'flex-end' },
  fabWrap: { borderRadius: 32, shadowColor: '#C4A836', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.4, shadowRadius: 12, elevation: 8 },
  fabInner: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', borderTopWidth: 1, borderTopColor: '#FFEEB5', borderBottomWidth: 1, borderBottomColor: '#8C741D' },
  fabOptionsCol: { marginBottom: 16, gap: 10 },
  fabOptionInner: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14, borderRadius: 20, borderTopWidth: 1, borderTopColor: '#3A404D', borderBottomWidth: 1, borderBottomColor: '#0E1013', minWidth: 180, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.4, shadowRadius: 8, elevation: 6 },
  fabOptionText: { fontSize: 15, fontWeight: '700', letterSpacing: 0.3 },

  // Modals
  modalOverlay: { flex: 1, backgroundColor: 'rgba(10,11,14,0.85)', justifyContent: 'center', paddingHorizontal: 32, paddingVertical: 24 },
  modalSheet: { borderRadius: 32, paddingBottom: 4, maxHeight: '90%', borderTopWidth: 1, borderTopColor: '#454C59', borderBottomWidth: 1, borderBottomColor: '#0E1013', overflow: 'hidden', flexShrink: 1 },
  sheetTitle: { color: '#FFFFFF', fontSize: 22, fontWeight: '800', marginBottom: 16, textAlign: 'center' },
  inputLabel: { color: '#8E9BAE', fontSize: 11, fontWeight: '800', letterSpacing: 2, marginBottom: 10, marginLeft: 4 },
  textInput: { backgroundColor: '#17191E', color: '#FFFFFF', fontSize: 18, fontWeight: '700', padding: 18, borderRadius: 16, borderWidth: 1, borderColor: '#2A2E35', marginBottom: 24 },
  submitBtn: { paddingVertical: 18, borderRadius: 28, alignItems: 'center', borderTopWidth: 1, borderTopColor: '#FFEEB5', borderBottomWidth: 1, borderBottomColor: '#8C741D' },
  submitBtnText: { color: '#2A240A', fontSize: 17, fontWeight: '800' },
  svcOuter: { marginBottom: 10, borderRadius: 18 },
  svcInner: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 18, borderRadius: 18, borderTopWidth: 1, borderTopColor: '#3A404D', borderBottomWidth: 1, borderBottomColor: '#0E1013' },
  svcName: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  svcPriceBadge: { backgroundColor: '#13151A', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10, borderTopWidth: 1, borderTopColor: '#0E1013', borderBottomWidth: 1, borderBottomColor: '#2A2E35' },
  svcPrice: { color: '#E2C275', fontSize: 14, fontWeight: '700' },
  starBtn: { marginRight: 12, padding: 4 },
  toggleRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 24 },
  toggleBox: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: '#3A404D', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  toggleBoxActive: { borderColor: '#4ADE80', backgroundColor: '#1B3A2A' },
  toggleLabel: { color: '#8E9BAE', fontSize: 14, fontWeight: '600' },

  // Mini modals
  miniModalBg: { flex: 1, backgroundColor: 'rgba(10,11,14,0.85)', justifyContent: 'center', paddingHorizontal: 30, paddingVertical: 24 },
  miniModal: { borderRadius: 28, padding: 24, borderTopWidth: 1, borderTopColor: '#454C59', borderBottomWidth: 1, borderBottomColor: '#0E1013', flexShrink: 1 },
  miniModalTitle: { color: '#FFFFFF', fontSize: 20, fontWeight: '800', marginBottom: 16, textAlign: 'center' },
  noteInput: { backgroundColor: '#17191E', color: '#FFFFFF', fontSize: 16, padding: 18, borderRadius: 16, borderWidth: 1, borderColor: '#2A2E35', marginBottom: 16, minHeight: 100, textAlignVertical: 'top' },
  miniModalBtn: { paddingVertical: 14, borderRadius: 24, alignItems: 'center', borderTopWidth: 1, borderTopColor: '#FFEEB5', borderBottomWidth: 1, borderBottomColor: '#8C741D' },
  miniModalBtnText: { color: '#2A240A', fontSize: 16, fontWeight: '800' },
  cancelBtn: { paddingVertical: 12, borderRadius: 20, alignItems: 'center', backgroundColor: '#2A2E35', marginTop: 8, borderTopWidth: 1, borderTopColor: '#3A404D', borderBottomWidth: 1, borderBottomColor: '#0E1013' },
  cancelBtnText: { color: '#8E9BAE', fontSize: 15, fontWeight: '700' },
  addonRow: { marginBottom: 8, borderRadius: 14 },
  addonRowInner: { flexDirection: 'row', alignItems: 'center', padding: 16, borderRadius: 14, borderTopWidth: 1, borderTopColor: '#3A404D', borderBottomWidth: 1, borderBottomColor: '#0E1013' },
  addonName: { color: '#FFFFFF', fontSize: 15, fontWeight: '600', flex: 1 },
  addonPrice: { color: '#8E9BAE', fontSize: 14, fontWeight: '700' },

  // CSV Export & OTA
  exportBtnInner: { flexDirection: 'row', paddingVertical: 16, borderRadius: 24, alignItems: 'center', justifyContent: 'center', borderTopWidth: 1, borderTopColor: '#FFEEB5', borderBottomWidth: 1, borderBottomColor: '#8C741D' },
  exportBtnText: { color: '#2A240A', fontSize: 16, fontWeight: '800' },
  emptyState: { alignItems: 'center', marginHorizontal: 32, marginTop: 8, marginBottom: 12, gap: 8 },
  emptyTitle: { color: '#FFFFFF', fontSize: 17, fontWeight: '800', textAlign: 'center' },
  emptyBody: { color: '#A0ADC0', fontSize: 15, fontWeight: '500', textAlign: 'center', lineHeight: 22 },

  // Android-only APK Upgrade Banner
  apkBannerWrap: { marginHorizontal: 20, marginTop: 14, marginBottom: 4 },
  apkBannerInner: { borderRadius: 18, padding: 14, borderWidth: 1, borderColor: '#5C4A1E' },
  apkBannerTitle: { color: '#E2C275', fontSize: 14, fontWeight: '800' },
  apkBannerDesc: { color: '#CBD5E1', fontSize: 12.5, fontWeight: '500', lineHeight: 18 },
  apkBannerBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 10, borderRadius: 12 },
  apkBannerBtnText: { color: '#2A240A', fontSize: 13.5, fontWeight: '800' },
});
