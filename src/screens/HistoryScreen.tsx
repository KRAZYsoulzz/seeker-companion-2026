import React, { useState, useMemo, useRef } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Modal, StyleSheet, KeyboardAvoidingView, Platform, TextInput, Alert, ActivityIndicator } from 'react-native';
import ViewShot from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useAppStore, computeDayTotals, DayData } from '../logic/store';
import { PrivacyDataButton } from '../components/AboutSheet';

// ── Date range helpers (week runs Friday–Thursday) ──
function getWeekRange(offset: number): [string, string] {
  const now = new Date();
  const day = now.getDay(); // 0=Sun ... 5=Fri
  // Find this Friday: if today is Fri(5) or later, use this week's Fri. Otherwise last Fri.
  const daysSinceFri = (day + 2) % 7; // days since last Friday
  const thisFri = new Date(now);
  thisFri.setDate(now.getDate() - daysSinceFri + (offset * 7));
  thisFri.setHours(0, 0, 0, 0);

  const thisThu = new Date(thisFri);
  thisThu.setDate(thisFri.getDate() + 6);

  return [toISO(thisFri), toISO(thisThu)];
}

function getMonthRange(): [string, string] {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  return [toISO(start), toISO(now)];
}

function getYTDRange(): [string, string] {
  const now = new Date();
  const start = new Date(now.getFullYear(), 0, 1);
  return [toISO(start), toISO(now)];
}

function toISO(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

type FilterKey = 'week' | 'lastweek' | 'month' | 'ytd' | 'custom';

export default function HistoryScreen() {
  const days = useAppStore((s) => s.days);
  const [noteText, setNoteText] = useState('');
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [filter, setFilter] = useState<FilterKey>('week');
  const [sharing, setSharing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [customStart, setCustomStart] = useState(toISO(new Date()));
  const [customEnd, setCustomEnd] = useState(toISO(new Date()));
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [draftStart, setDraftStart] = useState(customStart);
  const [draftEnd, setDraftEnd] = useState(customEnd);
  
  // Calendar state
  const [calDate, setCalDate] = useState(new Date()); // The month being viewed

  // Get range based on filter
  const [rangeStart, rangeEnd] = useMemo(() => {
    switch (filter) {
      case 'week': return getWeekRange(0);
      case 'lastweek': return getWeekRange(-1);
      case 'month': return getMonthRange();
      case 'ytd': return getYTDRange();
      case 'custom': return [customStart, customEnd];
    }
  }, [filter, customStart, customEnd]);

  // Filter days within range, filter internal items by searchQuery, sorted descending
  const dayEntries = useMemo(() => {
    const queries = searchQuery.split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
    const hasQuery = queries.length > 0;
    
    return Object.entries(days)
      .map(([dateStr, day]) => {
        if (dateStr < rangeStart || dateStr > rangeEnd) return null;
        
        let items = day.ticketItems;
        let exps = day.expenses;
        
        if (hasQuery) {
          items = items.filter(i => {
            const inPare = queries.some(q => i.name.toLowerCase().includes(q));
            const inAdd = (i.addons || []).some(a => queries.some(q => a.name.toLowerCase().includes(q)));
            return inPare || inAdd;
          });
          exps = exps.filter(e => queries.some(q => e.name.toLowerCase().includes(q)));
        }
        
        return [dateStr, { ...day, ticketItems: items, expenses: exps }] as const;
      })
      .filter((entry): entry is [string, DayData] => {
        if (!entry) return false;
        const day = entry[1];
        return day.ticketItems.length > 0 || day.expenses.length > 0;
      })
      .sort(([a], [b]) => b.localeCompare(a));
  }, [days, rangeStart, rangeEnd, searchQuery]);

  // Aggregate stats
  const allTotals = dayEntries.map(([_, day]) => computeDayTotals(day, searchQuery));
  const totalRevenue = allTotals.reduce((s, t) => s + t.totalEarnings, 0);
  const totalExp = allTotals.reduce((s, t) => s + t.totalExpenses, 0);
  const totalJobs = allTotals.reduce((s, t) => s + t.jobs, 0);
  const daysWithData = dayEntries.length;
  const avgJobsPerDay = daysWithData > 0 ? totalJobs / daysWithData : 0;
  const netEarnings = totalRevenue - totalExp;
  const totalMiles = searchQuery.trim()
    ? allTotals.reduce((s, t) => s + t.miles, 0)
    : Object.entries(days).reduce((sum, [dateStr, day]) => {
        if (dateStr < rangeStart || dateStr > rangeEnd) return sum;
        return sum + (day.odoEnd > day.odoStart ? day.odoEnd - day.odoStart : 0);
      }, 0);

  // Best/worst day
  let bestDay = { date: '—', amount: 0 };
  let worstDay = { date: '—', amount: Infinity };
  dayEntries.forEach(([dateStr, day]) => {
    const t = computeDayTotals(day, searchQuery);
    if (t.totalEarnings > bestDay.amount) bestDay = { date: dateStr, amount: t.totalEarnings };
    if (t.totalEarnings < worstDay.amount && t.totalEarnings > 0) worstDay = { date: dateStr, amount: t.totalEarnings };
  });
  if (worstDay.amount === Infinity) worstDay = { date: '—', amount: 0 };

  const fmtDate = (d: string) => d === '—' ? '—' : new Date(d + 'T12:00:00').toLocaleDateString(undefined, { month: 'numeric', day: 'numeric', year: '2-digit' });
  const fmtRange = (s: string, e: string) => `${fmtDate(s)} – ${fmtDate(e)}`;

  const viewShotRef = useRef<ViewShot>(null);

  const handleShare = async () => {
    if (sharing) return;
    if (Platform.OS === 'web') {
      Alert.alert('Mobile Only', 'P&L image sharing is available on the iOS and Android app.');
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
        Alert.alert('Share Error', 'Could not create the P&L image. Try again.');
        return;
      }
      await Sharing.shareAsync(uri, { UTI: 'public.jpeg', mimeType: 'image/jpeg', dialogTitle: 'Share P&L Report' });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Could not share the P&L report.';
      Alert.alert('Share Error', message);
    } finally {
      setSharing(false);
    }
  };

  const filters: { key: FilterKey; label: string }[] = [
    { key: 'week', label: 'This Week' },
    { key: 'lastweek', label: 'Last Week' },
    { key: 'month', label: 'This Month' },
    { key: 'ytd', label: 'YTD' },
    { key: 'custom', label: 'Custom' },
  ];

  const handleFilterPress = (key: FilterKey) => {
    if (key === 'custom') {
      setDraftStart(customStart);
      setDraftEnd(customEnd);
      setFilter('custom');
      setCustomModalOpen(true);
    } else {
      setFilter(key);
    }
  };

  const applyCustomDates = () => {
    if (!draftStart) return;
    const finalEnd = draftEnd || draftStart;
    setCustomStart(draftStart);
    setCustomEnd(finalEnd);
    setCustomModalOpen(false);
  };

  // Calendar Helpers
  const renderCalendar = () => {
    const year = calDate.getFullYear();
    const month = calDate.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const today = toISO(new Date());

    const days = [];
    // Padding for prev month
    for (let i = 0; i < firstDay; i++) {
      days.push(<View key={`pad-${i}`} style={s.calCell} />);
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const isStart = draftStart === dateStr;
      const isEnd = draftEnd === dateStr;
      const inRange = draftStart && draftEnd && dateStr > draftStart && dateStr < draftEnd;
      const isToday = today === dateStr;

      const handlePress = () => {
        if (!draftStart || (draftStart && draftEnd)) {
          setDraftStart(dateStr);
          setDraftEnd('');
        } else {
          if (dateStr < draftStart) {
            setDraftStart(dateStr);
            setDraftEnd('');
          } else {
            // Supports both single-day (dateStr === draftStart) and multi-day ranges
            setDraftEnd(dateStr);
          }
        }
      };

      const hasMultiDayRange = !!draftStart && !!draftEnd && draftEnd !== draftStart;

      days.push(
        <TouchableOpacity
          key={dateStr}
          onPress={handlePress}
          activeOpacity={0.8}
          style={s.calCell}
          accessibilityRole="button"
          accessibilityLabel={`${dateStr}${isStart ? ', range start' : ''}${isEnd ? ', range end' : ''}`}
          accessibilityState={{ selected: Boolean(isStart || isEnd) }}
        >
          {inRange && <View style={s.calRangeBg} />}
          {isStart && hasMultiDayRange && <View style={[s.calRangeBg, { left: '50%', borderTopLeftRadius: 0, borderBottomLeftRadius: 0 }]} />}
          {isEnd && hasMultiDayRange && <View style={[s.calRangeBg, { right: '50%', borderTopRightRadius: 0, borderBottomRightRadius: 0 }]} />}
          
          <View style={[
            s.calDay,
            isStart && s.calDaySelected,
            isEnd && s.calDaySelected,
            isToday && !isStart && !isEnd && s.calDayToday
          ]}>
            {(isStart || isEnd) ? (
              <LinearGradient colors={['#E5C87E','#C4A836']} style={[StyleSheet.absoluteFill, { borderRadius: 12 }]}>
                <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={s.calDayTextSelected}>{d}</Text>
                </View>
              </LinearGradient>
            ) : (
              <Text style={[s.calDayText, inRange && s.calDayTextInRange, isToday && s.calDayTextToday]}>{d}</Text>
            )}
          </View>
        </TouchableOpacity>
      );
    }

    return days;
  };

  const changeMonth = (offset: number) => {
    const next = new Date(calDate);
    next.setMonth(calDate.getMonth() + offset);
    setCalDate(next);
  };

  return (
    <SafeAreaView style={s.container} edges={['top', 'left', 'right']}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, paddingBottom: 160 }}>
        <ViewShot ref={viewShotRef} options={{ format: 'jpg', quality: 0.9 }} style={{ backgroundColor: '#13151A', paddingBottom: 20 }}>
          <View style={s.header}>
            <PrivacyDataButton />
            <View style={{ flex: 1, alignItems: 'center' }}>
              <Text style={s.headerLabel}>Performance</Text>
              <Text style={s.headerTitle} accessibilityRole="header">P&L Dashboard</Text>
            </View>
            <TouchableOpacity
              onPress={() => { void handleShare(); }}
              disabled={sharing}
              accessibilityRole="button"
              accessibilityLabel="Share profit and loss report"
              accessibilityState={{ busy: sharing, disabled: sharing }}
            >
              <LinearGradient colors={['#2A2E35','#1D2027']} style={s.shareBtnInner} start={{x:0,y:0}} end={{x:0,y:1}}>
                {sharing ? <ActivityIndicator color="#E2C275" size="small" /> : <Ionicons name="share-outline" size={20} color="#E2C275" />}
              </LinearGradient>
            </TouchableOpacity>
          </View>

      <View style={{ flex: 1 }}>
        {/* Filter Pills */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filterRow}>
          {filters.map((f) => (
            <TouchableOpacity
              key={f.key}
              onPress={() => handleFilterPress(f.key)}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel={f.label}
              accessibilityState={{ selected: filter === f.key }}
            >
              {filter === f.key ? (
                <LinearGradient colors={['#17191E','#22262D']} style={s.filterActive} start={{x:0,y:0}} end={{x:0,y:1}}>
                  <Text style={s.filterActiveText}>{f.label}</Text>
                </LinearGradient>
              ) : (
                <View style={s.filterInactive}>
                  <Text style={s.filterInactiveText}>{f.label}</Text>
                </View>
              )}
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* Date Range Label */}
        <Text style={s.rangeLabel}>{fmtRange(rangeStart, rangeEnd)}</Text>

        {/* Dynamic Search Bar */}
        <View style={{ paddingHorizontal: 24, paddingBottom: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#17191E', borderRadius: 16, borderWidth: 1, borderColor: '#2A2E35', paddingHorizontal: 16 }}>
            <Ionicons name="search" size={18} color="#8E9BAE" />
            <TextInput 
              style={{ flex: 1, height: 48, color: '#FFFFFF', paddingHorizontal: 12, fontSize: 15 }}
              placeholder="Filter by type (e.g. Solo, Tarp)"
              placeholderTextColor="#8E9BAE"
              accessibilityLabel="Filter history by service or expense"
              value={searchQuery}
              onChangeText={setSearchQuery}
              clearButtonMode="while-editing"
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery('')} accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Ionicons name="close-circle" size={18} color="#8E9BAE" />
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Summary Cards Row 1 */}
        <View style={s.cardRow}>
          <View style={s.cardWrap}>
            <LinearGradient colors={['#2A2E35','#1D2027']} style={s.statCard} start={{x:0,y:0}} end={{x:0,y:1}}>
              <Text style={s.statLabel}>TOTAL{'\n'}EARNINGS</Text>
              <Text style={s.statValueGold}>${totalRevenue.toFixed(2)}</Text>
            </LinearGradient>
          </View>
          <View style={s.cardWrap}>
            <LinearGradient colors={['#17191E','#22262D']} style={[s.statCard, s.statCardInset]} start={{x:0,y:0}} end={{x:0,y:1}}>
              <Text style={s.statLabel}>TOTAL{'\n'}EXPENSES</Text>
              <Text style={s.statValueRed}>${totalExp.toFixed(2)}</Text>
            </LinearGradient>
          </View>
        </View>

        <View style={s.cardRow}>
          <View style={s.cardWrap}>
            <LinearGradient colors={['#17191E','#22262D']} style={[s.statCard, s.statCardInset]} start={{x:0,y:0}} end={{x:0,y:1}}>
              <Text style={s.statLabel}>NET{'\n'}EARNINGS</Text>
              <Text style={s.statValueGold}>${netEarnings.toFixed(2)}</Text>
            </LinearGradient>
          </View>
          <View style={s.cardWrap}>
            <LinearGradient colors={['#17191E','#22262D']} style={[s.statCard, s.statCardInset]} start={{x:0,y:0}} end={{x:0,y:1}}>
              <Text style={s.statLabel}>AVG{'\n'}JOBS/DAY</Text>
              <Text style={s.statValue}>{avgJobsPerDay.toFixed(2)}</Text>
            </LinearGradient>
          </View>
        </View>

        <View style={s.cardRow}>
          <View style={s.cardWrap}>
            <LinearGradient colors={['#1B3A2A','#17191E']} style={[s.statCard, s.statCardInset]} start={{x:0,y:0}} end={{x:0,y:1}}>
              <Text style={s.statLabelGreen}>BEST DAY</Text>
              <Text style={s.statSmallDate}>{fmtDate(bestDay.date)}</Text>
              <Text style={s.statValueGreen}>${bestDay.amount.toFixed(2)}</Text>
            </LinearGradient>
          </View>
          <View style={s.cardWrap}>
            <LinearGradient colors={['#2A1515','#17191E']} style={[s.statCard, s.statCardInset]} start={{x:0,y:0}} end={{x:0,y:1}}>
              <Text style={s.statLabelRed}>WORST DAY</Text>
              <Text style={s.statSmallDate}>{fmtDate(worstDay.date)}</Text>
              <Text style={s.statValueRed}>${worstDay.amount.toFixed(2)}</Text>
            </LinearGradient>
          </View>
        </View>

        <View style={s.cardRow}>
          <View style={s.cardWrap}>
            <LinearGradient colors={['#17191E','#22262D']} style={[s.statCard, s.statCardInset]} start={{x:0,y:0}} end={{x:0,y:1}}>
              <Text style={s.statLabel}>TOTAL{'\n'}JOBS</Text>
              <Text style={s.statValue}>{totalJobs}</Text>
            </LinearGradient>
          </View>
          <View style={s.cardWrap}>
            <LinearGradient colors={['#17191E','#22262D']} style={[s.statCard, s.statCardInset]} start={{x:0,y:0}} end={{x:0,y:1}}>
              <Text style={s.statLabel}>TOTAL{'\n'}MILES</Text>
              <Text style={s.statValue}>{totalMiles.toLocaleString()}</Text>
            </LinearGradient>
          </View>
        </View>

        {/* History */}
        <Text style={s.sectionLabel}>HISTORY</Text>

        {dayEntries.length === 0 ? (
          <View style={s.emptyState}>
            <LinearGradient colors={['#17191E','#22262D']} style={s.emptyCircle} start={{x:0,y:0}} end={{x:0,y:1}}>
              <Ionicons name="calendar-outline" size={48} color="#2A2F38" />
            </LinearGradient>
            <Text style={s.emptyText} maxFontSizeMultiplier={1.6}>No tickets or expenses in this date range.</Text>
          </View>
        ) : (
          dayEntries.map(([dateStr, day]) => {
            const t = computeDayTotals(day, searchQuery);
            return (
              <View key={dateStr} style={s.dayBlock}>
                <LinearGradient colors={['#2A2E35','#1D2027']} style={s.dayHeader} start={{x:0,y:0}} end={{x:0,y:1}}>
                  <Text style={s.dayDateText}>
                    {new Date(dateStr + 'T12:00:00').toLocaleDateString(undefined, { month: 'numeric', day: 'numeric', year: 'numeric' })}
                  </Text>
                  <View style={s.dayTotalBadge}>
                    <Text style={s.dayTotalText}>${t.totalEarnings.toFixed(2)}</Text>
                  </View>
                </LinearGradient>

                {day.ticketItems.map((item) => {
                  const queries = searchQuery.split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
                  const hasQuery = queries.length > 0;
                  
                  const parentMatches = hasQuery ? queries.some(q => item.name.toLowerCase().includes(q)) : true;
                  
                  const matchingAddons = (item.addons || []).filter(a => 
                    !hasQuery || parentMatches || queries.some(q => a.name.toLowerCase().includes(q))
                  );

                  if (hasQuery && !parentMatches && matchingAddons.length === 0) return null;

                  const addonTotal = matchingAddons.reduce((sum, a) => sum + a.price * a.qty, 0);
                  const parentPrice = (!hasQuery || parentMatches) ? item.price * item.qty : 0;
                  const claimTotal = parentPrice + addonTotal;
                  
                  const hasNotes = !!item.notes;
                  return (
                    <View key={item.id}>
                      {(!hasQuery || parentMatches) && (
                        <View style={s.claimRow}>
                          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', marginRight: 10 }}>
                            <Text style={s.claimName} numberOfLines={2}>{item.name}</Text>
                            {hasNotes && (
                              <TouchableOpacity
                                onPress={() => { setNoteText(item.notes || ''); setNoteModalOpen(true); }}
                                style={s.noteBadge}
                                accessibilityRole="button"
                                accessibilityLabel={`View notes for ${item.name}`}
                              >
                                <Ionicons name="chatbubble-ellipses" size={14} color="#60A5FA" />
                              </TouchableOpacity>
                            )}
                          </View>
                          <Text style={s.claimPrice}>${claimTotal.toFixed(2)}</Text>
                        </View>
                      )}
                      {matchingAddons.map((addon, idx) => (
                        <View key={`${addon.name}-${idx}`} style={s.addonRow}>
                          <Text style={s.addonName} numberOfLines={2}>
                            {'  ↳ '}{addon.name}{addon.qty > 1 ? ` (x${addon.qty})` : ''}
                          </Text>
                          <Text style={s.addonPrice}>+${(addon.price * (addon.qty || 1)).toFixed(2)}</Text>
                        </View>
                      ))}
                    </View>
                  );
                })}

                {day.expenses.map((exp) => (
                  <View key={exp.id} style={s.claimRow}>
                    <Text style={s.expenseName}>{exp.name}</Text>
                    <Text style={s.expensePrice}>-${exp.amount.toFixed(2)}</Text>
                  </View>
                ))}
              </View>
            );
          })
        )}
      </View>
      </ViewShot>
      </ScrollView>

      {/* Note Viewer */}
      <Modal visible={noteModalOpen} transparent animationType="fade" onRequestClose={() => setNoteModalOpen(false)}>
        <TouchableOpacity style={s.noteModalBg} activeOpacity={1} onPress={() => setNoteModalOpen(false)}>
          <LinearGradient colors={['#2A2D35','#181A1F']} style={s.noteModal} start={{x:0,y:0}} end={{x:0,y:1}}>
              <View style={{ alignItems: 'center', marginBottom: 20 }}>
                <Text style={s.noteModalTitle}>📝 Notes</Text>
              </View>
            <Text style={s.noteModalText}>{noteText}</Text>
            <TouchableOpacity onPress={() => setNoteModalOpen(false)}>
              <LinearGradient colors={['#2B2F38','#1D2027']} style={s.noteModalBtn} start={{x:0,y:0}} end={{x:0,y:1}}>
                <Text style={s.noteModalBtnText}>Close</Text>
              </LinearGradient>
            </TouchableOpacity>
          </LinearGradient>
        </TouchableOpacity>
      </Modal>

      {/* Custom Date Modal */}
      <Modal visible={customModalOpen} transparent animationType="slide" onRequestClose={() => setCustomModalOpen(false)}>
        <View style={s.noteModalBg}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flexShrink: 1, maxHeight: '100%' }}>
            <LinearGradient colors={['#2A2D35','#181A1F']} style={s.noteModal} start={{x:0,y:0}} end={{x:0,y:1}}>
              <View style={{ alignItems: 'center', marginBottom: 20 }}>
                <Text style={s.noteModalTitle}>📅 Select Range</Text>
                <Text style={s.calSub}>{draftStart ? (draftEnd ? (draftEnd === draftStart ? fmtDate(draftStart) : `${fmtDate(draftStart)} — ${fmtDate(draftEnd)}`) : `${fmtDate(draftStart)} (tap end date or Apply)`) : 'Tap a date to start'}</Text>
              </View>
              
              <View style={s.calHeader}>
                <TouchableOpacity onPress={() => changeMonth(-1)} style={s.calNavBtn} accessibilityRole="button" accessibilityLabel="Previous month">
                  <Ionicons name="chevron-back" size={20} color="#E2C275" />
                </TouchableOpacity>
                <Text style={s.calMonthTitle}>
                  {calDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
                </Text>
                <TouchableOpacity onPress={() => changeMonth(1)} style={s.calNavBtn} accessibilityRole="button" accessibilityLabel="Next month">
                  <Ionicons name="chevron-forward" size={20} color="#E2C275" />
                </TouchableOpacity>
              </View>

              <View style={s.calWeekDays}>
                {['S','M','T','W','T','F','S'].map((wd, i) => (
                  <Text key={i} style={s.calWeekDayText}>{wd}</Text>
                ))}
              </View>

              <View style={s.calGrid}>
                {renderCalendar()}
              </View>

              <TouchableOpacity onPress={applyCustomDates} disabled={!draftStart} style={{ marginTop: 10 }}>
                <LinearGradient 
                  colors={!draftStart ? ['#3A404D','#2A2E35'] : ['#E5C87E','#C4A836']} 
                  style={s.applyBtn} 
                  start={{x:0,y:0}} end={{x:0,y:1}}
                >
                  <Text style={[s.applyBtnText, !draftStart && { color: '#8E9BAE' }]}>Apply Filter</Text>
                </LinearGradient>
              </TouchableOpacity>
                <TouchableOpacity onPress={() => setCustomModalOpen(false)} style={[s.noteModalBtn, { marginTop: 12 }]}>
                <Text style={s.noteModalBtnText}>Cancel</Text>
              </TouchableOpacity>
            </LinearGradient>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#13151A' },
  header: { paddingHorizontal: 24, paddingTop: 24, paddingBottom: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  headerLabel: { color: '#8E9BAE', fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1.5, marginBottom: 4, textAlign: 'center' },
  headerTitle: { color: '#FFFFFF', fontSize: 26, fontWeight: '800', letterSpacing: -0.5, textAlign: 'center' },
  shareBtnInner: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderTopWidth: 1, borderTopColor: '#3A404D', borderBottomWidth: 1, borderBottomColor: '#0E1013' },

  // Filters
  filterRow: { paddingHorizontal: 24, gap: 10, paddingBottom: 12 },
  filterActive: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 16, borderTopWidth: 1, borderTopColor: '#0E1013', borderBottomWidth: 1, borderBottomColor: '#303540' },
  filterActiveText: { color: '#E2C275', fontSize: 14, fontWeight: '800' },
  filterInactive: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 16, borderWidth: 1, borderColor: '#2A2E35' },
  filterInactiveText: { color: '#A0ADC0', fontSize: 14, fontWeight: '700' },
  rangeLabel: { color: '#A0ADC0', fontSize: 12, fontWeight: '600', textAlign: 'center', marginBottom: 16 },

  // Stat cards
  cardRow: { flexDirection: 'row', paddingHorizontal: 24, gap: 12, marginBottom: 12 },
  cardWrap: { flex: 1, borderRadius: 20, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.25, shadowRadius: 8, elevation: 3 },
  statCard: { padding: 16, borderRadius: 20, borderTopWidth: 1, borderTopColor: '#3A404D', borderBottomWidth: 1, borderBottomColor: '#0E1013' },
  statCardInset: { borderTopColor: '#0E1013', borderBottomColor: '#303540' },
  statLabel: { color: '#8E9BAE', fontSize: 11, fontWeight: '800', letterSpacing: 1.2, marginBottom: 8, lineHeight: 15 },
  statLabelGreen: { color: '#4ADE80', fontSize: 11, fontWeight: '800', letterSpacing: 1.2, marginBottom: 4 },
  statLabelRed: { color: '#F87171', fontSize: 11, fontWeight: '800', letterSpacing: 1.2, marginBottom: 4 },
  statSmallDate: { color: '#8E9BAE', fontSize: 11, fontWeight: '600', marginBottom: 6 },
  statValue: { color: '#FFFFFF', fontSize: 20, fontWeight: '900', letterSpacing: -0.5 },
  statValueGold: { color: '#E2C275', fontSize: 20, fontWeight: '900', letterSpacing: -0.5 },
  statValueGreen: { color: '#4ADE80', fontSize: 18, fontWeight: '900' },
  statValueRed: { color: '#F87171', fontSize: 20, fontWeight: '900', letterSpacing: -0.5 },

  sectionLabel: { color: '#A0ADC0', fontSize: 12, fontWeight: '800', letterSpacing: 2, paddingHorizontal: 28, marginTop: 20, marginBottom: 16 },

  emptyState: { alignItems: 'center', justifyContent: 'center', marginTop: 40 },
  emptyCircle: { width: 100, height: 100, borderRadius: 50, alignItems: 'center', justifyContent: 'center', borderTopWidth: 1, borderTopColor: '#0E1013', borderBottomWidth: 1, borderBottomColor: '#303540', marginBottom: 20 },
  emptyText: { color: '#A0ADC0', fontSize: 15, fontWeight: '500', textAlign: 'center', lineHeight: 22 },

  // Day blocks
  dayBlock: { marginHorizontal: 24, marginBottom: 16 },
  dayHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14, borderRadius: 16, borderTopWidth: 1, borderTopColor: '#3A404D', borderBottomWidth: 1, borderBottomColor: '#0E1013' },
  dayDateText: { color: '#E2C275', fontSize: 15, fontWeight: '800' },
  dayTotalBadge: { backgroundColor: '#13151A', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12 },
  dayTotalText: { color: '#E2C275', fontSize: 16, fontWeight: '800' },

  claimRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: '#1D2027', backgroundColor: '#17191E' },
  claimName: { color: '#FFFFFF', fontSize: 14, fontWeight: '600', flex: 1 },
  claimPrice: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  noteBadge: { marginLeft: 8, width: 24, height: 24, borderRadius: 12, backgroundColor: '#1B2A3A', alignItems: 'center', justifyContent: 'center' },

  addonRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#1D2027', backgroundColor: '#14161A' },
  addonName: { color: '#4ADE80', fontSize: 13, fontWeight: '600', flex: 1, marginRight: 10 },
  addonPrice: { color: '#4ADE80', fontSize: 13, fontWeight: '700' },

  expenseName: { color: '#F87171', fontSize: 14, fontWeight: '600' },
  expensePrice: { color: '#F87171', fontSize: 14, fontWeight: '700' },

  noteModalBg: { flex: 1, backgroundColor: 'rgba(10,11,14,0.85)', justifyContent: 'center', paddingHorizontal: 30, paddingVertical: 24 },
  noteModal: { borderRadius: 28, padding: 24, borderTopWidth: 1, borderTopColor: '#454C59', borderBottomWidth: 1, borderBottomColor: '#0E1013', maxHeight: '90%', flexShrink: 1 },
  noteModalTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: '800', marginBottom: 4, textAlign: 'center' },
  calSub: { color: '#8E9BAE', fontSize: 13, fontWeight: '600', textAlign: 'center' },
  noteModalText: { color: '#A0ADC0', fontSize: 16, fontWeight: '500', lineHeight: 24, marginBottom: 24 },
  noteModalBtn: { paddingVertical: 12, borderRadius: 20, alignItems: 'center', borderTopWidth: 1, borderTopColor: '#3A404D', borderBottomWidth: 1, borderBottomColor: '#0E1013' },
  noteModalBtnText: { color: '#8E9BAE', fontSize: 15, fontWeight: '700' },

  inputLabel: { color: '#8E9BAE', fontSize: 10, fontWeight: '800', letterSpacing: 1.5, marginBottom: 8, marginLeft: 4 },
  customInput: { backgroundColor: '#17191E', color: '#FFFFFF', fontSize: 16, fontWeight: '700', padding: 14, borderRadius: 12, borderWidth: 1, borderColor: '#2A2E35', marginBottom: 20 },
  applyBtn: { paddingVertical: 14, borderRadius: 20, alignItems: 'center', borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.1)', borderBottomWidth: 1, borderBottomColor: 'rgba(0,0,0,0.3)', marginTop: 10 },
  applyBtnText: { color: '#2A240A', fontSize: 16, fontWeight: '800' },
  calHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, marginTop: 10 },
  calNavBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 20, backgroundColor: '#17191E' },
  calMonthTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  calWeekDays: { flexDirection: 'row', marginBottom: 8 },
  calWeekDayText: { flex: 1, textAlign: 'center', color: '#A0ADC0', fontSize: 11, fontWeight: '800' },
  calGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  calCell: { width: '14.28%', height: 44, alignItems: 'center', justifyContent: 'center' },
  calDay: { width: 32, height: 32, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  calDayToday: { borderWidth: 1, borderColor: '#3B82F6' },
  calDaySelected: { backgroundColor: 'transparent' },
  calDayText: { color: '#8E9BAE', fontSize: 14, fontWeight: '600' },
  calDayTextSelected: { color: '#2A240A', fontSize: 14, fontWeight: '800' },
  calDayTextInRange: { color: '#E2C275' },
  calDayTextToday: { color: '#3B82F6' },
  calRangeBg: { position: 'absolute', top: 6, bottom: 6, left: 0, right: 0, backgroundColor: 'rgba(226, 194, 117, 0.15)' },
});
