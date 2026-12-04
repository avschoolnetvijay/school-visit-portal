import { OpenLocationCode } from 'open-location-code';
import { parseDateRobust } from './utils.js';

const OLC_REGEX = /([2-9C-VX-Zc-vx-z]{2,8}\+[2-9C-VX-Zc-vx-z]{2,})/i;
const sharedOlcInstance = new OpenLocationCode();

/**
 * Build a UDISE -> first observed Google Plus Code map from Visit 360 logs
 * for fallback distance checks when one side lacks a Plus Code.
 */
export const buildUdiseToPlusCodeMap = (visit360 = []) => {
    const map = {};
    (visit360 || []).forEach((row) => {
        const u = String(row.udise_code || '').trim();
        if (!u || map[u]) return;
        const inMatch = String(row.in_address || '').match(OLC_REGEX);
        const outMatch = String(row.out_address || '').match(OLC_REGEX);
        if (inMatch) map[u] = inMatch[1];
        else if (outMatch) map[u] = outMatch[1];
    });
    return map;
};

/**
 * Compute geodesic distance (meters) between In and Out addresses using Google Plus Codes.
 */
export const calculateAddressDistanceMeters = (
    inAddress,
    outAddress,
    udiseCode = null,
    udiseToPlusCodeMap = null,
    schoolObj = null
) => {
    if (!inAddress && !outAddress) return null;

    const matchIn = inAddress ? String(inAddress).match(OLC_REGEX) : null;
    const matchOut = outAddress ? String(outAddress).match(OLC_REGEX) : null;

    let codeIn = matchIn ? matchIn[1].toUpperCase() : null;
    let codeOut = matchOut ? matchOut[1].toUpperCase() : null;
    let isApprox = false;
    let fallbackInfo = '';

    let schoolPlusCode = null;
    const cleanUdise = udiseCode ? String(udiseCode).trim() : '';
    if (cleanUdise) {
        if (udiseToPlusCodeMap && udiseToPlusCodeMap[cleanUdise]) {
            schoolPlusCode = String(udiseToPlusCodeMap[cleanUdise]).toUpperCase();
        } else if (schoolObj && (schoolObj.plus_code || schoolObj.pluscode)) {
            schoolPlusCode = String(schoolObj.plus_code || schoolObj.pluscode).trim().toUpperCase();
        }
    }

    if (!codeIn && codeOut) {
        codeIn = schoolPlusCode || codeOut;
        isApprox = true;
        fallbackInfo = schoolPlusCode
            ? 'Entry GPS missing; resolved to school location fallback.'
            : 'Entry GPS missing; assumed same as exit location.';
    } else if (codeIn && !codeOut) {
        codeOut = schoolPlusCode || codeIn;
        isApprox = true;
        fallbackInfo = schoolPlusCode
            ? 'Exit GPS missing; resolved to school location fallback.'
            : 'Exit GPS missing; assumed same as entry location.';
    } else if (!codeIn && !codeOut) {
        if (!schoolPlusCode) return null;
        codeIn = schoolPlusCode;
        codeOut = schoolPlusCode;
        isApprox = true;
        fallbackInfo = 'Both GPS logs missing Plus Code; resolved to school location fallback.';
    }

    try {
        const refLat = 24.25;
        const refLng = 86.80;
        const fullIn = codeIn.indexOf('+') < 8 ? sharedOlcInstance.recoverNearest(codeIn, refLat, refLng) : codeIn;
        const fullOut = codeOut.indexOf('+') < 8 ? sharedOlcInstance.recoverNearest(codeOut, refLat, refLng) : codeOut;

        const decIn = sharedOlcInstance.decode(fullIn);
        const decOut = sharedOlcInstance.decode(fullOut);

        const lat1 = decIn.latitudeCenter;
        const lon1 = decIn.longitudeCenter;
        const lat2 = decOut.latitudeCenter;
        const lon2 = decOut.longitudeCenter;

        const R = 6371000;
        const dLat = (lat2 - lat1) * Math.PI / 180;
        const dLon = (lon2 - lon1) * Math.PI / 180;
        const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        const distance = R * c;

        const tooltip = isApprox
            ? `${fallbackInfo} (Calculated Dist: ${(distance / 1000).toFixed(2)} km)`
            : `In/Out GPS distance calculated exactly from Plus Codes: ${(distance / 1000).toFixed(2)} km`;

        return { distance, isApprox, tooltip };
    } catch {
        return null;
    }
};

const SCHOOL_CLOSE_MIN = 16 * 60;       // 4:00 PM cutoff (after school 3:00 PM dismissal)
const FIRST_SCHOOL_CUTOFF_MIN = 9 * 60 + 30; // 9:30 AM cutoff for 1st school check-in
const AFTERNOON_CUTOFF_MIN = 13 * 60;   // 1:00 PM cutoff (no visit/location update after 1 PM)
const GRACE_MINUTES = 60;               // +1 Hr grace window after Visit 360 Out Time
const LOW_FIELD_HOURS = 4.0;            // < 4.0 hrs spent in schools on a single day
const HIGH_DIST_METERS = 1000;          // > 1 KM In/Out GPS mismatch threshold

const pad2 = (n) => String(n).padStart(2, '0');

export const toYMD = (d) => {
    if (!d || isNaN(d.getTime())) return '';
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
};

export const formatMinutesAMPM = (mins) => {
    if (mins === null || mins === undefined || isNaN(mins)) return '-';
    const total = ((Math.round(mins) % 1440) + 1440) % 1440;
    let h = Math.floor(total / 60);
    const m = total % 60;
    const ampm = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    return `${pad2(h)}:${pad2(m)} ${ampm}`;
};

export const formatDeltaDuration = (absMins) => {
    const m = Math.round(Math.abs(absMins));
    if (m < 60) return `${m}m`;
    const hrs = Math.floor(m / 60);
    const rem = m % 60;
    return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
};

// Parse "11:12:00", "14:21", or "02:21 PM" to minutes from midnight
export const parseClockMinutes = (timeStr) => {
    if (timeStr === null || timeStr === undefined || timeStr === '') return null;
    if (typeof timeStr === 'number' && timeStr >= 0 && timeStr < 1) {
        return Math.round(timeStr * 1440);
    }
    const clean = String(timeStr).trim().toUpperCase();
    const match = clean.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?/);
    if (!match) return null;
    let h = parseInt(match[1], 10);
    const m = parseInt(match[2], 10);
    const ampm = match[4];
    if (ampm === 'PM' && h < 12) h += 12;
    if (ampm === 'AM' && h === 12) h = 0;
    if (h < 0 || h > 23 || m < 0 || m > 59) return null;
    return h * 60 + m;
};

// Parse Excel serial float (e.g. 46356.4419) or string ("11/30/2026 10:36:21 AM", "2026-11-30T10:36:21", etc.)
export const parseSubmitDateTime = (rawSubmit, fallbackVisitDate = '') => {
    if (rawSubmit === null || rawSubmit === undefined || rawSubmit === '') return null;

    if (typeof rawSubmit === 'number' && rawSubmit > 20000) {
        const ms = Math.round((rawSubmit - 25569) * 86400 * 1000);
        const dt = new Date(ms);
        if (isNaN(dt.getTime())) return null;
        const dateStr = `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
        const minutes = dt.getUTCHours() * 60 + dt.getUTCMinutes();
        return { dateStr, minutes, timeLabel: formatMinutesAMPM(minutes) };
    }

    if (rawSubmit instanceof Date && !isNaN(rawSubmit.getTime())) {
        const minutes = rawSubmit.getHours() * 60 + rawSubmit.getMinutes();
        return { dateStr: toYMD(rawSubmit), minutes, timeLabel: formatMinutesAMPM(minutes) };
    }

    const str = String(rawSubmit).trim();
    if (!str) return null;

    const timeMatch = str.match(/(\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM)?)/i);
    const minutes = timeMatch ? parseClockMinutes(timeMatch[1]) : null;

    // Extract date portion smartly, disambiguating MM/DD/YYYY vs DD/MM/YYYY using fallbackVisitDate
    let dateStr = '';
    const isoMatch = str.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
    if (isoMatch) {
        dateStr = `${isoMatch[1]}-${pad2(isoMatch[2])}-${pad2(isoMatch[3])}`;
    } else {
        const slashMatch = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
        if (slashMatch) {
            const p1 = parseInt(slashMatch[1], 10);
            const p2 = parseInt(slashMatch[2], 10);
            const yr = parseInt(slashMatch[3], 10);
            if (p2 > 12) {
                dateStr = `${yr}-${pad2(p1)}-${pad2(p2)}`; // MM/DD/YYYY
            } else if (p1 > 12) {
                dateStr = `${yr}-${pad2(p2)}-${pad2(p1)}`; // DD/MM/YYYY
            } else {
                const optUS = `${yr}-${pad2(p1)}-${pad2(p2)}`;
                const optIN = `${yr}-${pad2(p2)}-${pad2(p1)}`;
                if (fallbackVisitDate === optUS) dateStr = optUS;
                else if (fallbackVisitDate === optIN) dateStr = optIN;
                else dateStr = /AM|PM/i.test(str) ? optUS : optIN;
            }
        } else {
            const parsed = parseDateRobust(str);
            if (parsed) dateStr = toYMD(parsed);
        }
    }

    if (!dateStr || minutes === null) return null;
    return { dateStr, minutes, timeLabel: formatMinutesAMPM(minutes) };
};

export const isAutoVisitOutRecord = (s360) => {
    if (!s360) return false;
    return String(s360.remarks || '').toLowerCase().includes('auto updated visit out');
};

/**
 * Evaluate submission compliance (`submitdate` vs Visit 360 Out/In + universal 4:00 PM school cutoff).
 * Applies the 4 PM / different-day Out-of-School rule even when Visit 360 has NO match!
 */
export const evaluateSubmissionCompliance = ({ portalVisits = [], s360Record = null, visitDateStr = '' }) => {
    const parsedSubs = portalVisits
        .map((v) => {
            const raw = v.submitdate ?? v.submit_date ?? v.submitted_at ?? v.submit_time;
            return parseSubmitDateTime(raw, visitDateStr);
        })
        .filter(Boolean);

    if (parsedSubs.length === 0) {
        return {
            status: 'NO_SUBMIT_TIME',
            isGap: false,
            isGrace: false,
            isCompliant: false,
            label: 'No Submit Time',
            shortText: 'No submitdate in upload',
            submitLabel: null,
        };
    }

    // Use the latest submission if ICT & Smart reports were merged on the same school-day
    const sub = parsedSubs.reduce((latest, cur) => {
        if (cur.dateStr !== latest.dateStr) return cur.dateStr > latest.dateStr ? cur : latest;
        return cur.minutes > latest.minutes ? cur : latest;
    }, parsedSubs[0]);

    const submitLabel = sub.dateStr === visitDateStr ? sub.timeLabel : `${sub.dateStr} ${sub.timeLabel}`;
    const isDiffDay = Boolean(visitDateStr && sub.dateStr !== visitDateStr);
    const isAfter4PM = !isDiffDay && sub.minutes > SCHOOL_CLOSE_MIN;

    // Universal rule: Different date OR strictly after 4:00 PM -> Always Out-of-School Gap!
    if (isDiffDay) {
        const diffDirection = sub.dateStr > visitDateStr ? 'Next/Later Day' : 'Prior Day';
        return {
            status: 'LATE_DIFF_DAY',
            isGap: true,
            isGrace: false,
            isCompliant: false,
            label: 'Out-of-School (Diff Day)',
            shortText: `Submitted ${diffDirection} (${sub.dateStr} ${sub.timeLabel})`,
            submitLabel,
            sub,
        };
    }

    if (isAfter4PM) {
        const after4Mins = sub.minutes - SCHOOL_CLOSE_MIN;
        return {
            status: 'LATE_AFTER_4PM',
            isGap: true,
            isGrace: false,
            isCompliant: false,
            label: 'Out-of-School (> 4 PM)',
            shortText: `Submitted at ${sub.timeLabel} (+${formatDeltaDuration(after4Mins)} past 4:00 PM cutoff)`,
            submitLabel,
            sub,
        };
    }

    // No Visit 360 match, but same-day <= 4:00 PM
    if (!s360Record) {
        return {
            status: 'SAME_DAY_OK_NO_360',
            isGap: false,
            isGrace: false,
            isCompliant: true,
            label: 'Same-Day ≤ 4 PM',
            shortText: `Submitted at ${sub.timeLabel} (within school hours; no 360 punch)`,
            submitLabel,
            sub,
        };
    }

    // Matched with Visit 360 In & Out times
    const inMin = parseClockMinutes(s360Record.in_time);
    const outMin = parseClockMinutes(s360Record.out_time);
    const isAutoOut = isAutoVisitOutRecord(s360Record);

    if (inMin !== null && sub.minutes < inMin) {
        return {
            status: 'BEFORE_IN',
            isGap: true,
            isGrace: false,
            isCompliant: false,
            label: 'Pre-Visit Submit',
            shortText: `Submitted ${formatDeltaDuration(inMin - sub.minutes)} BEFORE Visit-In (${sub.timeLabel})`,
            submitLabel,
            sub,
        };
    }

    if (outMin !== null) {
        const afterOut = sub.minutes - outMin;
        if (afterOut <= 0) {
            return {
                status: 'ON_SITE',
                isGap: false,
                isGrace: false,
                isCompliant: true,
                label: 'On-Site Timely',
                shortText: isAutoOut
                    ? `Submitted at ${sub.timeLabel} (360 Out was auto-updated)`
                    : `Submitted ${formatDeltaDuration(afterOut)} before Visit-Out (${sub.timeLabel})`,
                submitLabel,
                sub,
            };
        }
        if (afterOut <= GRACE_MINUTES) {
            return {
                status: 'GRACE',
                isGap: false,
                isGrace: true,
                isCompliant: true,
                label: 'Grace (≤1 Hr Out)',
                shortText: `Submitted +${formatDeltaDuration(afterOut)} after Out Time (within 1 hr grace)`,
                submitLabel,
                sub,
            };
        }
        return {
            status: 'LATE_POST_EXIT',
            isGap: true,
            isGrace: false,
            isCompliant: false,
            label: 'Late (> Out + 1 Hr)',
            shortText: `Submitted +${formatDeltaDuration(afterOut)} AFTER Out Time (${sub.timeLabel})`,
            submitLabel,
            sub,
        };
    }

    return {
        status: 'SAME_DAY_OK_NO_360',
        isGap: false,
        isGrace: false,
        isCompliant: true,
        label: 'Same-Day ≤ 4 PM',
        shortText: `Submitted at ${sub.timeLabel}`,
        submitLabel,
        sub,
    };
};

/**
 * Compute full Visit 360 + Portal Submit + JHPMS/EduStat audit summary and per-day timeline structures.
 */
export const computeVisit360FullAudit = ({
    cc360RecordsByDate = {},
    portalVisitsByDate = {},
    assignedSchoolUdises = new Set(),
    jhpmsByUdiseMap = {},
    edustatByUdiseMap = {},
    startDate = '',
    endDate = '',
    udiseToPlusCodeMap = {},
    schoolsMap = {},
    calculateAddressDistanceMeters,
}) => {
    // 1. Index JHPMS & EduStat activity for CC's assigned schools by YYYY-MM-DD date
    const jhpmsSchoolsByDate = {}; // date -> Set(udise)
    const eduHoursByDateUdise = {}; // date -> Map(udise -> hours)
    const activeDataDates = new Set([
        ...Object.keys(cc360RecordsByDate),
        ...Object.keys(portalVisitsByDate),
    ]);

    const inRange = (dStr) => {
        if (!dStr) return false;
        if (startDate && dStr < startDate) return false;
        if (endDate && dStr > endDate) return false;
        return true;
    };

    assignedSchoolUdises.forEach((ud) => {
        (jhpmsByUdiseMap[ud] || []).forEach((j) => {
            const parsed = parseDateRobust(j.date);
            const dStr = toYMD(parsed);
            if (!inRange(dStr)) return;
            if (!jhpmsSchoolsByDate[dStr]) jhpmsSchoolsByDate[dStr] = new Set();
            jhpmsSchoolsByDate[dStr].add(ud);
        });

        (edustatByUdiseMap[ud] || []).forEach((e) => {
            const parsed = parseDateRobust(e.date);
            const dStr = toYMD(parsed);
            if (!inRange(dStr)) return;
            const hrs = parseFloat(e.hours) || 0;
            if (!eduHoursByDateUdise[dStr]) eduHoursByDateUdise[dStr] = {};
            eduHoursByDateUdise[dStr][ud] = (eduHoursByDateUdise[dStr][ud] || 0) + hrs;
        });
    });

    const sortedDates = Array.from(activeDataDates).sort().reverse();

    // Global accumulators
    let activeDaysCount = 0;
    let totalShiftHours = 0;
    let schoolVisitsCount360 = 0;
    let schoolVisitsDuration360 = 0;

    let totalMatchedVisits = 0;
    let totalPortalOnlyVisits = 0;
    let total360OnlyVisits = 0;

    let autoOutVisitsCount = 0;
    const autoOutSchools = new Set();
    const autoOutDays = new Set();

    let over1KmVisitsCount = 0;
    const over1KmDays = new Set();

    const below4HrDates = [];
    let below4HrDaysCount = 0;

    const below4HrWorkingDates = [];
    let below4HrWorkingDaysCount = 0;

    let totalSchoolDays360 = 0;
    let lateFirstInDaysCount = 0;
    let onTimeFirstInDaysCount = 0;
    const lateFirstInDates = [];

    let totalTracked360Days = 0;
    let ccVisitDays360 = 0;
    let schoolVisitDays360 = 0;
    let otherOnlyVisitDays360 = 0;
    let dayShiftOnlyDays360 = 0;
    let noVisitAfter1PmDaysCount = 0;
    const noVisitAfter1PmDates = [];

    let portalOnlyDaysCount = 0;
    let portalVisitZero360DaysCount = 0;

    let totalWithSubmitTime = 0;
    let onSiteCount = 0;
    let graceCount = 0;
    let lateGapVisitsCount = 0;
    let lateWithout360Count = 0;
    let beforeInCount = 0;
    const lateGapDays = new Set();

    // JHPMS vs EduStat summary across ALL dates in range (not just visit dates!)
    const jhpmsNoEdustatDays = new Set();
    const jhpmsNoEdustatSchools = new Set();
    let jhpmsNoEdustatSchoolDaysCount = 0;

    Object.entries(jhpmsSchoolsByDate).forEach(([dStr, jhpSet]) => {
        const eduMap = eduHoursByDateUdise[dStr] || {};
        jhpSet.forEach((ud) => {
            if (!(eduMap[ud] > 0)) {
                jhpmsNoEdustatDays.add(dStr);
                jhpmsNoEdustatSchools.add(ud);
                jhpmsNoEdustatSchoolDaysCount++;
            }
        });
    });

    const exceptionRows = [];

    const dayAudits = sortedDates.map((date) => {
        const recs360 = cc360RecordsByDate[date] || [];
        const recsPortalRaw = portalVisitsByDate[date] || [];

        // Group portal visits per UDISE on the same day, preserving all submitdates & remarks
        const portalGroups = {};
        recsPortalRaw.forEach((vp) => {
            const u = String(vp.udise_code || '').trim();
            if (!portalGroups[u]) portalGroups[u] = [];
            portalGroups[u].push(vp);
        });

        const groupedPortalList = Object.entries(portalGroups).map(([, list]) => {
            if (list.length === 1) return { merged: list[0], rawList: list };
            const base = { ...list[0] };
            const types = list.map((v) => String(v.visit_type || '').toLowerCase());
            const hasIct = types.some((t) => t.includes('ict'));
            const hasSmart = types.some((t) => t.includes('smart'));
            base.visit_type = hasIct && hasSmart
                ? 'ICT + Smart'
                : Array.from(new Set(list.map((v) => v.visit_type).filter(Boolean))).join(' + ');
            const uniqueTimes = Array.from(new Set(list.map((v) => v.visit_time).filter(Boolean)));
            if (uniqueTimes.length > 0) base.visit_time = uniqueTimes.join(' / ');
            return { merged: base, rawList: list };
        });

        const dayInOut = recs360.find((r) => String(r.visit_type).toLowerCase().includes('day')) || null;
        const nonDayRecs360 = recs360.filter((r) => !String(r.visit_type || '').toLowerCase().includes('day'));
        const schools360 = nonDayRecs360.filter((r) => String(r.visit_type || '').toLowerCase().includes('school'));
        const otherRecs360 = nonDayRecs360.filter((r) => !String(r.visit_type || '').toLowerCase().includes('school'));

        if (dayInOut) {
            activeDaysCount++;
            totalShiftHours += parseFloat(dayInOut.duration) || 0;
        }

        const totalSchoolHours360 = schools360.reduce((sum, s) => sum + (parseFloat(s.duration) || 0), 0);
        const totalOtherHours360 = otherRecs360.reduce((sum, o) => sum + (parseFloat(o.duration) || 0), 0);
        const totalWorkingHours360 = totalSchoolHours360 + totalOtherHours360;
        schoolVisitsCount360 += schools360.length;
        schoolVisitsDuration360 += totalSchoolHours360;

        // Low Field Time (< 4 Hrs spent in schools ONLY vs Working Time = School + Other + Office)
        const has360Activity = recs360.length > 0;
        const isBelow4HrDay = has360Activity && totalSchoolHours360 < LOW_FIELD_HOURS;
        if (isBelow4HrDay) {
            below4HrDaysCount++;
            below4HrDates.push({ date, schoolHours: Number(totalSchoolHours360.toFixed(1)), shiftHours: dayInOut ? Number((parseFloat(dayInOut.duration) || 0).toFixed(1)) : 0 });
        }
        const isBelow4HrWorkingDay = has360Activity && totalWorkingHours360 < LOW_FIELD_HOURS;
        if (isBelow4HrWorkingDay) {
            below4HrWorkingDaysCount++;
            below4HrWorkingDates.push({
                date,
                workingHours: Number(totalWorkingHours360.toFixed(1)),
                schoolHours: Number(totalSchoolHours360.toFixed(1)),
                otherHours: Number(totalOtherHours360.toFixed(1)),
            });
        }

        // 1st School Check-In Time (> 9:30 AM cutoff across days with Visit 360 school punches)
        let firstSchoolInMin = null;
        let firstSchoolRec = null;
        schools360.forEach((sRec) => {
            const mins = parseClockMinutes(sRec.in_time);
            if (mins !== null && (firstSchoolInMin === null || mins < firstSchoolInMin)) {
                firstSchoolInMin = mins;
                firstSchoolRec = sRec;
            }
        });
        const firstSchoolInLabel = firstSchoolInMin !== null ? formatMinutesAMPM(firstSchoolInMin) : null;
        const isLateFirstIn = firstSchoolInMin !== null && firstSchoolInMin > FIRST_SCHOOL_CUTOFF_MIN;
        if (firstSchoolInMin !== null) {
            totalSchoolDays360++;
            if (isLateFirstIn) {
                lateFirstInDaysCount++;
                const firstSchoolName = firstSchoolRec?.place_name || schoolsMap[String(firstSchoolRec?.udise_code || '').trim()]?.school_name || 'Unknown School';
                lateFirstInDates.push({ date, timeLabel: firstSchoolInLabel, schoolName: firstSchoolName });
                exceptionRows.push({
                    date,
                    schoolName: firstSchoolName,
                    udise: String(firstSchoolRec?.udise_code || '').trim(),
                    category: 'Late 1st School Check-In (> 9:30 AM)',
                    detail: `1st School In: ${firstSchoolInLabel} (+${formatDeltaDuration(firstSchoolInMin - FIRST_SCHOOL_CUTOFF_MIN)} after 9:30 AM)`,
                });
            } else {
                onTimeFirstInDaysCount++;
            }
        }

        // No Visit / Location Update After 1:00 PM (last school/other Out/In <= 1:00 PM or 0 non-day visits on shift day)
        let lastLocationMin = null;
        let lastLocationRec = null;
        nonDayRecs360.forEach((rec) => {
            const outM = parseClockMinutes(rec.out_time);
            const inM = parseClockMinutes(rec.in_time);
            const endM = outM !== null && inM !== null ? Math.max(outM, inM) : (outM !== null ? outM : inM);
            if (endM !== null && (lastLocationMin === null || endM > lastLocationMin)) {
                lastLocationMin = endM;
                lastLocationRec = rec;
            }
        });
        const lastLocationTimeLabel = lastLocationMin !== null ? formatMinutesAMPM(lastLocationMin) : null;
        const isNoVisitAfter1Pm = has360Activity && (
            nonDayRecs360.length === 0 || (lastLocationMin !== null && lastLocationMin <= AFTERNOON_CUTOFF_MIN)
        );
        if (has360Activity) {
            totalTracked360Days++;
            if (nonDayRecs360.length > 0) {
                ccVisitDays360++;
                if (schools360.length > 0) schoolVisitDays360++;
                else otherOnlyVisitDays360++;
            } else {
                dayShiftOnlyDays360++;
            }
        }
        if (isNoVisitAfter1Pm) {
            noVisitAfter1PmDaysCount++;
            const lastSchoolName = lastLocationRec?.place_name || schoolsMap[String(lastLocationRec?.udise_code || '').trim()]?.school_name || 'No School Visit';
            const detailLabel = nonDayRecs360.length === 0
                ? 'Shift logged with 0 school/location visits'
                : `Last school/location activity ended at ${lastLocationTimeLabel} (≤ 1:00 PM)`;
            noVisitAfter1PmDates.push({
                date,
                lastTimeLabel: lastLocationTimeLabel || '0 Visits',
                schoolName: lastSchoolName,
            });
            exceptionRows.push({
                date,
                schoolName: lastSchoolName,
                udise: String(lastLocationRec?.udise_code || '').trim() || '—',
                category: 'No Visit After 1:00 PM',
                detail: detailLabel,
            });
        }

        const matchedRows = [];
        const portalOnlyRows = [];
        const trackingOnlyRows = [];
        const udisesIn360 = new Set();

        let dayAutoOut = false;
        let dayOver1Km = false;
        let dayLateSubmit = false;

        const recordSubmitStats = (submitEval, isMatched, schoolName, udise) => {
            if (submitEval.status === 'NO_SUBMIT_TIME') return;
            totalWithSubmitTime++;
            if (submitEval.status === 'ON_SITE' || submitEval.status === 'SAME_DAY_OK_NO_360') onSiteCount++;
            else if (submitEval.status === 'GRACE') graceCount++;
            else if (submitEval.status === 'BEFORE_IN') {
                beforeInCount++;
                dayLateSubmit = true;
                lateGapDays.add(date);
                exceptionRows.push({
                    date, schoolName, udise,
                    category: 'Pre-Visit Submit',
                    detail: submitEval.shortText,
                });
            } else if (submitEval.isGap) {
                lateGapVisitsCount++;
                if (!isMatched) lateWithout360Count++;
                dayLateSubmit = true;
                lateGapDays.add(date);
                exceptionRows.push({
                    date, schoolName, udise,
                    category: submitEval.label,
                    detail: submitEval.shortText,
                });
            }
        };

        schools360.forEach((s360) => {
            const u360 = String(s360.udise_code || '').trim();
            udisesIn360.add(u360);

            const distObj = calculateAddressDistanceMeters
                ? calculateAddressDistanceMeters(
                    s360.in_address,
                    s360.out_address,
                    s360.udise_code,
                    udiseToPlusCodeMap,
                    schoolsMap[u360]
                )
                : null;
            const isAutoOut = isAutoVisitOutRecord(s360);
            const isOver1Km = Boolean(distObj && distObj.distance > HIGH_DIST_METERS);
            const sName = s360.place_name || schoolsMap[u360]?.school_name || 'Unknown School';

            if (isAutoOut) {
                autoOutVisitsCount++;
                if (u360) autoOutSchools.add(u360);
                autoOutDays.add(date);
                dayAutoOut = true;
                exceptionRows.push({
                    date, schoolName: sName, udise: u360,
                    category: 'Auto Visit-Out (No Manual Out)',
                    detail: `In: ${s360.in_time || '-'} | Remarks: ${s360.remarks}`,
                });
            }
            if (isOver1Km) {
                over1KmVisitsCount++;
                over1KmDays.add(date);
                dayOver1Km = true;
                exceptionRows.push({
                    date, schoolName: sName, udise: u360,
                    category: 'GPS Dist > 1 KM',
                    detail: `In/Out Distance: ${(distObj.distance / 1000).toFixed(2)} km`,
                });
            }

            const portalEntry = groupedPortalList.find((p) => String(p.merged.udise_code || '').trim() === u360);
            if (portalEntry) {
                totalMatchedVisits++;
                const submitEval = evaluateSubmissionCompliance({
                    portalVisits: portalEntry.rawList,
                    s360Record: s360,
                    visitDateStr: date,
                });
                recordSubmitStats(submitEval, true, sName, u360);
                matchedRows.push({ tracking: s360, portal: portalEntry.merged, distObj, isAutoOut, isOver1Km, submitEval });
            } else {
                total360OnlyVisits++;
                trackingOnlyRows.push({ tracking: s360, distObj, isAutoOut, isOver1Km });
                exceptionRows.push({
                    date, schoolName: sName, udise: u360,
                    category: '360 Only (Report Pending)',
                    detail: `Punched In (${s360.in_time || '-'}) in Visit 360, no Portal Visit report`,
                });
            }
        });

        groupedPortalList.forEach(({ merged, rawList }) => {
            const up = String(merged.udise_code || '').trim();
            if (!udisesIn360.has(up)) {
                totalPortalOnlyVisits++;
                const sName = merged.school_name || merged.school || schoolsMap[up]?.school_name || 'Unknown School';
                const submitEval = evaluateSubmissionCompliance({
                    portalVisits: rawList,
                    s360Record: null,
                    visitDateStr: date,
                });
                recordSubmitStats(submitEval, false, sName, up);
                portalOnlyRows.push({ portal: merged, submitEval });
                exceptionRows.push({
                    date, schoolName: sName, udise: up,
                    category: 'Portal Only (360 Missing)',
                    detail: `Reported (${merged.visit_type || 'Visit'}) on Portal, no Visit 360 GPS record`,
                });
            }
        });

        // JHPMS vs EduStat stats for that specific day across CC's assigned schools
        const dayJhpSet = jhpmsSchoolsByDate[date] || new Set();
        const dayEduMap = eduHoursByDateUdise[date] || {};
        const jhpmsOnlyNoEdustatList = [];
        let edustatUpdatedCount = 0;

        assignedSchoolUdises.forEach((ud) => {
            if (dayEduMap[ud] > 0) edustatUpdatedCount++;
            if (dayJhpSet.has(ud) && !(dayEduMap[ud] > 0)) {
                jhpmsOnlyNoEdustatList.push({
                    udise: ud,
                    schoolName: schoolsMap[ud]?.school_name || ud,
                });
            }
        });

        const otherLocationRows = otherRecs360.map((oRec) => {
            const uo = String(oRec.udise_code || '').trim();
            const distObj = calculateAddressDistanceMeters
                ? calculateAddressDistanceMeters(oRec.in_address, oRec.out_address, oRec.udise_code, udiseToPlusCodeMap, schoolsMap[uo])
                : null;
            const isAutoOut = isAutoVisitOutRecord(oRec);
            const isOver1Km = Boolean(distObj && distObj.distance > HIGH_DIST_METERS);
            return { tracking: oRec, distObj, isAutoOut, isOver1Km };
        });

        const hasMismatch = portalOnlyRows.length > 0 || trackingOnlyRows.length > 0;
        const hasJhpmsVisitNo360 = portalOnlyRows.length > 0;
        const hasJhpmsEduGap = jhpmsOnlyNoEdustatList.length > 0;
        if (hasJhpmsVisitNo360) portalOnlyDaysCount++;
        if (recsPortalRaw.length > 0 && nonDayRecs360.length === 0) portalVisitZero360DaysCount++;

        return {
            date,
            dayInOut,
            totalSchoolHours360,
            totalOtherHours360,
            totalWorkingHours360,
            isBelow4HrDay,
            isBelow4HrWorkingDay,
            firstSchoolInMin,
            firstSchoolInLabel,
            isLateFirstIn,
            lastLocationTimeLabel,
            isNoVisitAfter1Pm,
            matchedRows,
            portalOnlyRows,
            trackingOnlyRows,
            otherLocationRows,
            jhpmsUpdatedCount: dayJhpSet.size,
            edustatUpdatedCount,
            jhpmsOnlyNoEdustatList,
            flags: {
                hasMismatch,
                hasJhpmsVisitNo360,
                hasLateSubmit: dayLateSubmit,
                hasOver1Km: dayOver1Km,
                hasAutoOut: dayAutoOut,
                isBelow4HrDay,
                isBelow4HrWorkingDay,
                isLateFirstIn,
                isNoVisitAfter1Pm,
                hasOtherVisits: otherLocationRows.length > 0,
                hasJhpmsEduGap,
            },
        };
    });

    const avgShift = activeDaysCount > 0 ? (totalShiftHours / activeDaysCount).toFixed(1) : '0.0';
    const avgSchoolTime = schoolVisitsCount360 > 0 ? Math.round((schoolVisitsDuration360 * 60) / schoolVisitsCount360) : 0;
    const discrepancyCount = totalPortalOnlyVisits + total360OnlyVisits;
    const compliantCount = onSiteCount + graceCount;
    const compliantRatePct = totalWithSubmitTime > 0 ? Math.round((compliantCount / totalWithSubmitTime) * 100) : null;
    const firstInOnTimePct = totalSchoolDays360 > 0 ? Math.round((onTimeFirstInDaysCount / totalSchoolDays360) * 100) : null;

    return {
        summary: {
            activeDaysCount,
            totalShiftHours: totalShiftHours.toFixed(1),
            avgShift,
            avgSchoolTime,
            schoolVisitsCount360,
            totalMatchedVisits,
            totalPortalOnlyVisits,
            portalOnlyDaysCount,
            portalVisitZero360DaysCount,
            total360OnlyVisits,
            discrepancyCount,
            ccVisitDays360,
            schoolVisitDays360,
            otherOnlyVisitDays360,
            dayShiftOnlyDays360,
            autoOutVisitsCount,
            autoOutSchoolsCount: autoOutSchools.size,
            autoOutDaysCount: autoOutDays.size,
            over1KmVisitsCount,
            over1KmDaysCount: over1KmDays.size,
            below4HrDaysCount,
            below4HrDates,
            below4HrWorkingDaysCount,
            below4HrWorkingDates,
            totalSchoolDays360,
            lateFirstInDaysCount,
            onTimeFirstInDaysCount,
            firstInOnTimePct,
            lateFirstInDates,
            totalTracked360Days,
            noVisitAfter1PmDaysCount,
            noVisitAfter1PmDates,
            submitAudit: {
                totalWithSubmitTime,
                onSiteCount,
                graceCount,
                lateGapVisitsCount,
                lateWithout360Count,
                beforeInCount,
                lateGapDaysCount: lateGapDays.size,
                compliantRatePct,
            },
            jhpmsNoEdustatDaysCount: jhpmsNoEdustatDays.size,
            jhpmsNoEdustatSchoolDaysCount,
            jhpmsNoEdustatSchoolsCount: jhpmsNoEdustatSchools.size,
        },
        dayAudits,
        exceptionRows,
    };
};

/**
 * Compute peer benchmark: maximum unique non-Day Visit 360 days achieved by any CC/DEF
 * in the exact same [startDate..endDate] period, returning the benchmark count and CC name.
 */
export const computeVisit360PeerBenchmark = ({
    visit360 = [],
    startDate = '',
    endDate = '',
    selectedCC = '',
    ccNameMapping = {},
}) => {
    const byCC = {}; // cleanKey -> { displayName, dates: Set }
    const norm = (n) => String(n || '').trim().toLowerCase();
    const selKey = norm(ccNameMapping[selectedCC] || selectedCC);

    (visit360 || []).forEach((row) => {
        const dStr = row.visit_date ? String(row.visit_date).split('T')[0] : '';
        if (!dStr) return;
        if (startDate && dStr < startDate) return;
        if (endDate && dStr > endDate) return;

        // Ignore Day In/Out rows — ONLY count actual visits (School / Other / Office)
        const vType = String(row.visit_type || '').toLowerCase();
        if (vType.includes('day')) return;

        const rawName = String(row.staff_name || '').trim();
        if (!rawName) return;
        const resolved = String(ccNameMapping[rawName] || rawName).trim();
        const key = resolved.toLowerCase();
        if (!byCC[key]) byCC[key] = { displayName: resolved, dates: new Set() };
        byCC[key].dates.add(dStr);
    });

    const entries = Object.entries(byCC).map(([key, info]) => ({
        key,
        name: info.displayName,
        days: info.dates.size,
    }));

    let maxPeerDays = 0;
    entries.forEach((e) => {
        if (e.days > maxPeerDays) maxPeerDays = e.days;
    });

    const topWinners = entries
        .filter((e) => e.days === maxPeerDays && maxPeerDays > 0)
        .sort((a, b) => a.name.localeCompare(b.name));

    const maxPeerCCName = topWinners.length > 0 ? topWinners[0].name : 'N/A';
    const tiedCount = Math.max(0, topWinners.length - 1);
    const selectedRec = entries.find((e) => e.key === selKey);
    const ccVisitDays = selectedRec ? selectedRec.days : 0;
    const gapVsMax = Math.max(0, maxPeerDays - ccVisitDays);
    const achvPct = maxPeerDays > 0 ? Math.round((ccVisitDays / maxPeerDays) * 100) : null;

    return {
        ccVisitDays,
        maxPeerDays,
        maxPeerCCName,
        tiedCount,
        gapVsMax,
        achvPct,
    };
};
