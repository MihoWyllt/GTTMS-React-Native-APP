import React, { useRef } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { COLORS } from '../theme/colors';
import { USER_ROLES, WEEK_SCHEDULE } from '../models/gttmsData';
import { GttmsDayGrid } from '../components/GttmsComponents';

export function ScheduleScreen({
  role,
  selectedDayIndex,
  onSelectDay,
  onViewRouteClick,
  darkMode,
}) {
  const scrollRef = useRef(null);
  const rowOffsetsRef = useRef({});

  const isDriver = role === USER_ROLES.DRIVER;
  const bg = darkMode ? COLORS.darkBg : COLORS.lightBg;
  const cardSurface = darkMode ? COLORS.darkCard : COLORS.lightCard;
  const textPrimary = darkMode ? COLORS.darkTextPrimary : COLORS.lightTextPrimary;
  const slateLabel = darkMode ? COLORS.darkTextSecondary : COLORS.slateLabel;

  // Keep CURRENT anchored to today's day (0=SUN .. 6=SAT); top grid highlights matching bottom row
  const todayIndex = new Date().getDay();
  const safeSelectedIdx = Math.max(0, Math.min(selectedDayIndex, WEEK_SCHEDULE.length - 1));
  const currentDay = WEEK_SCHEDULE[todayIndex];
  const comingUp = WEEK_SCHEDULE.filter((_, idx) => idx !== todayIndex);

  const handleTopDaySelect = (idx) => {
    onSelectDay(idx);
    if (idx === todayIndex) {
      scrollRef.current?.scrollTo({ y: 0, animated: true });
      return;
    }
    const targetY = rowOffsetsRef.current[WEEK_SCHEDULE[idx].dayNumber];
    if (typeof targetY === 'number') {
      scrollRef.current?.scrollTo({ y: Math.max(0, targetY - 12), animated: true });
    }
  };

  const renderRowCard = (day, highlighted) => {
    const dayIndex = day.dayNumber - 1;
    const rowBg = highlighted ? COLORS.brandBlue : cardSurface;
    const fg = highlighted ? '#FFFFFF' : COLORS.brandBlue;

    return (
      <TouchableOpacity
        key={day.dayNumber}
        activeOpacity={0.85}
        onPress={() => onSelectDay(dayIndex)}
        onLayout={(e) => {
          rowOffsetsRef.current[day.dayNumber] = e.nativeEvent.layout.y;
        }}
        style={[
          styles.rowCard,
          { backgroundColor: rowBg },
          highlighted && styles.rowCardHighlighted,
        ]}
      >
        <View style={styles.leftDayCol}>
          <Text style={[styles.rowNum, { color: fg }]}>{day.dayNumber}</Text>
          <Text style={[styles.rowShort, { color: fg }]}>{day.shortDay}</Text>
        </View>

        <View style={styles.midCol}>
          <Text style={[styles.rowTitle, { color: fg }]}>
            {isDriver ? day.driverRouteTitle : day.wasteOrRouteTitle}
          </Text>
          <Text style={[styles.rowTime, { color: fg }]}>{day.timeWindow}</Text>
        </View>

        <TouchableOpacity
          disabled={!isDriver}
          onPress={onViewRouteClick}
          style={styles.rightCol}
        >
          <Text
            style={[
              styles.rowRightText,
              {
                color: fg,
                textDecorationLine: isDriver ? 'underline' : 'none',
              },
            ]}
          >
            {isDriver ? 'View\nRoute' : day.truckLabel.replace(' ', '\n')}
          </Text>
        </TouchableOpacity>
      </TouchableOpacity>
    );
  };

  return (
    <ScrollView
      ref={scrollRef}
      style={[styles.root, { backgroundColor: bg }]}
      contentContainerStyle={styles.content}
    >
      <Text style={[styles.pageTitle, { color: textPrimary }]}>
        {isDriver ? 'Schedule/Routes' : 'Schedule'}
      </Text>

      <GttmsDayGrid
        days={WEEK_SCHEDULE}
        selectedIndex={safeSelectedIdx}
        onSelectDay={handleTopDaySelect}
        darkMode={darkMode}
      />

      <Text style={[styles.sectionLabel, { color: slateLabel }]}>CURRENT (TODAY)</Text>
      {renderRowCard(currentDay, safeSelectedIdx === todayIndex)}

      <Text style={[styles.sectionLabel, { color: slateLabel, marginTop: 18 }]}>COMING UP</Text>
      <View style={styles.upcomingList}>
        {comingUp.map((day) => renderRowCard(day, day.dayNumber - 1 === safeSelectedIdx))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: {
    paddingHorizontal: 18,
    paddingTop: 28,
    paddingBottom: 24,
  },
  pageTitle: {
    fontSize: 32,
    fontWeight: '800',
    marginBottom: 20,
    paddingHorizontal: 6,
  },
  sectionLabel: {
    marginTop: 24,
    marginBottom: 8,
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  upcomingList: {
    gap: 8,
  },
  rowCard: {
    height: 68,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: COLORS.brandBlue,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
  },
  rowCardHighlighted: {
    elevation: 4,
  },
  leftDayCol: {
    width: 44,
    alignItems: 'center',
  },
  rowNum: {
    fontSize: 22,
    fontWeight: '800',
  },
  rowShort: {
    fontSize: 13,
    fontWeight: '800',
  },
  midCol: {
    flex: 1,
    alignItems: 'center',
  },
  rowTitle: {
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
  },
  rowTime: {
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
  rightCol: {
    width: 58,
    alignItems: 'center',
  },
  rowRightText: {
    fontSize: 14,
    fontWeight: '800',
    textAlign: 'center',
  },
});
