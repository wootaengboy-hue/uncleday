---
name: 엉클데이 Uncle Day
description: 베트남 뷰티·마사지를 처음 찾는 여행객을 챙겨 주는 믿음직한 동네 아저씨
colors:
  navy: "#0E2843"
  orange: "#FD6A00"
  orange-button: "#F06000"
  orange-button-hover: "#D95700"
  orange-deep: "#C45100"
  orange-tag-text: "#B04700"
  green: "#116241"
  green-tint: "#E5F0EA"
  cream: "#FFF8E8"
  sand: "#F4EAD8"
  beige: "#E1CEB0"
  line: "#EEE2CB"
  surface: "#FFFFFF"
  sub-text: "#5B6676"
  kakao: "#FEE500"
  kakao-text: "#191600"
typography:
  display:
    fontFamily: "Jua, 'Noto Sans KR', sans-serif"
    fontSize: "26px"
    fontWeight: 400
    lineHeight: 1.35
  headline:
    fontFamily: "'Pretendard Variable', Pretendard, -apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', 'Malgun Gothic', sans-serif"
    fontSize: "28px"
    fontWeight: 800
    lineHeight: 1.25
    letterSpacing: "-0.03em"
  headline-wide:
    fontFamily: "'Pretendard Variable', Pretendard, sans-serif"
    fontSize: "34px"
    fontWeight: 800
    lineHeight: 1.25
    letterSpacing: "-0.03em"
  title:
    fontFamily: "'Pretendard Variable', Pretendard, sans-serif"
    fontSize: "22px"
    fontWeight: 800
    lineHeight: 1.7
    letterSpacing: "-0.03em"
  subtitle:
    fontFamily: "'Pretendard Variable', Pretendard, sans-serif"
    fontSize: "16px"
    fontWeight: 800
    lineHeight: 1.7
  body:
    fontFamily: "'Pretendard Variable', Pretendard, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.7
    letterSpacing: "-0.01em"
  label:
    fontFamily: "'Pretendard Variable', Pretendard, sans-serif"
    fontSize: "13px"
    fontWeight: 600
    lineHeight: 1.7
  logo:
    fontFamily: "Poppins, sans-serif"
    fontSize: "22px"
    fontWeight: 800
  button:
    fontFamily: "'Pretendard Variable', Pretendard, sans-serif"
    fontSize: "19px"
    fontWeight: 800
    lineHeight: 1.3
rounded:
  tag: "8px"
  sm: "10px"
  md: "12px"
  card: "14px"
  lg: "16px"
  button: "20px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "6px"
  md: "8px"
  lg: "10px"
  page: "16px"
  section: "36px"
components:
  button-primary:
    backgroundColor: "{colors.orange-button}"
    textColor: "{colors.surface}"
    typography: "{typography.button}"
    rounded: "{rounded.button}"
    padding: "14px"
  button-primary-hover:
    backgroundColor: "{colors.orange-button-hover}"
  button-header-consult:
    backgroundColor: "{colors.orange-deep}"
    textColor: "{colors.surface}"
    rounded: "{rounded.button}"
  button-kakao:
    backgroundColor: "{colors.kakao}"
    textColor: "{colors.kakao-text}"
    rounded: "{rounded.button}"
    padding: "10px 16px"
  chip:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.navy}"
    rounded: "{rounded.lg}"
    padding: "6px 14px"
  chip-selected:
    backgroundColor: "{colors.green}"
    textColor: "{colors.surface}"
  tag:
    backgroundColor: "{colors.sand}"
    textColor: "{colors.navy}"
    typography: "{typography.label}"
    rounded: "{rounded.tag}"
    padding: "3px 9px"
  tag-category:
    backgroundColor: "{colors.green}"
    textColor: "{colors.surface}"
    rounded: "{rounded.tag}"
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.navy}"
    rounded: "{rounded.card}"
  input-search:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.button}"
    padding: "10px 14px"
---

# Design System: 엉클데이 Uncle Day

## Overview

**Creative North Star: "믿음직한 동네 아저씨"**

말이 안 통하는 곳에서 처음 가게를 고르는 여행객을 편하게 챙겨 주는 안내자다.
분위기는 **따뜻하고 또렷하게**다.
크림색 바탕 위에 남색 큰 글씨를 놓고, 할 일은 크고 둥근 주황 버튼 하나로 보여 준다.
화면은 평평하고, 눈에 띄어야 하는 것만 빛이 난다.

**Key Characteristics:**
- 크림 바탕, 흰 카드, 얇은 베이지 선
- 굵은 제목(800)과 넉넉한 줄 간격의 본문(1.7)
- 크고 둥근 버튼, 화면 아래에 붙는 상담 바
- 아저씨 캐릭터와 업종 사진
- 13개 언어에서 넘치지 않는 짧은 글

## Colors

따뜻한 크림 바탕에 남색 글씨, 주황은 행동, 초록은 선택과 가격이다.

### Primary
- **아저씨 주황** (#FD6A00): 로고와 배너. 브랜드의 얼굴이다.
- **버튼 주황** (#F06000, 올렸을 때 #D95700): 큰 버튼. 흰 글씨를 19px 800 이상으로만 얹는다.
- **진한 주황** (#C45100): 작은 주황 버튼(PC 머리글 상담하기). 흰 글씨가 잘 읽혀야 하는 자리다.
- **태그 주황 글씨** (#B04700): 연한 주황 바탕 위 태그 글씨.

### Secondary
- **안심 초록** (#116241, 연한 바탕 #E5F0EA): 선택된 지역 칩, 업종 태그, 가격, 영업 중 표시, 둥근 채팅 버튼.

### Neutral
- **엉클 남색** (#0E2843): 제목과 본문 글씨, 배너 바탕.
- **보조 글씨 회색** (#5B6676): 설명과 작은 글.
- **크림 바탕** (#FFF8E8): 모든 손님 화면의 바탕.
- **모래** (#F4EAD8) · **베이지** (#E1CEB0) · **선** (#EEE2CB): 태그 바탕, 장식, 테두리.
- **흰 카드** (#FFFFFF)

### Tertiary
- **카카오 노랑** (#FEE500, 글씨 #191600): 카카오톡 상담에만 쓴다.

### Named Rules
**The 큰 버튼 Rule.** #F06000 위의 흰 글씨는 큰 굵은 글씨(19px 800)일 때만 쓴다. 작은 글씨 버튼은 명암비 4.5 이상인 색(#C45100 등)을 쓴다.

## Typography

**Display Font:** Jua (첫 화면 배너 제목에만)
**Body Font:** Pretendard Variable (시스템 한글 글꼴로 이어받음)
**Logo Font:** Poppins (로고 글자)

**Character:** 본문과 제목은 한 글꼴로 또렷하게, 둥근 Jua는 배너 인사말 한 곳에서만 친근함을 낸다.

### Hierarchy
- **Display** (400, 26px): 첫 화면 배너 제목.
- **Headline** (800, 휴대폰 28px · PC 34px, 1.25): 업체 이름.
- **Title** (800, 22px): 구역 제목. 위 36px, 아래 14px 여백.
- **Subtitle** (800, 16px): 상자 안 제목. 본문과 크기가 같고 굵기로만 구분한다.
- **Body** (400, 16px, 1.7): 소개와 설명. 한글은 낱말 단위로 줄을 바꾼다 (`word-break: keep-all`).
- **Label** (600~700, 13~14px): 태그, 영업 상태, 칩.
- **Button** (800, 19px, 1.3): 큰 버튼.

## Layout

가운데 한 줄 배치이고, 본문 폭은 최대 1000px, 좌우 여백 16px다.
구역 사이는 36px, 요소 사이는 6~10px를 가장 많이 쓴다.
화면 확인 기준은 휴대폰 390px와 PC 1440px다.
업체 사진 비율은 상세 맨 위 16:9, 목록 카드 3:2다.
업체 페이지 아래에는 상담 바가 고정된다.
머리글은 언어가 길어도 한 줄을 지킨다.

## Elevation & Depth

평평한 것이 기본이다.
깊이는 크림 바탕과 흰 카드의 차이, 그리고 1px 베이지 선으로 만든다.
머리글과 아래 상담 바는 그림자 대신 선 하나로 나눈다.

### Shadow Vocabulary
- **마우스를 올림** (`box-shadow: 0 6px 16px rgba(14, 40, 67, .08)`): 업종 카드처럼 누를 수 있는 것에 반응할 때.
- **선택됨** (`box-shadow: 0 0 0 2px #116241 inset`): 고른 업종.
- **인증업체 빛** (`box-shadow: 0 0 0 2px rgba(255, 179, 0, .35)`, 배지 `0 2px 10px rgba(253, 106, 0, .45)`): 엉클 인증업체 카드와 배지에만.

### Named Rules
**The 평평한 기본 Rule.** 가만히 있는 화면에는 그림자를 두지 않는다. 빛나는 효과는 인증업체에만 쓴다.

## Shapes

모서리는 둥글다.
태그 8px, 작은 상자 10~12px, 카드 14px, 큰 상자 16px, 버튼과 검색창 20px, 알약 모양은 999px, 아이콘 버튼은 원이다.
테두리는 1px 베이지(#EEE2CB)다.

## Components

크고 둥글게, 누르기 쉽게 만든다.

### Buttons
- **Shape:** 둥근 모서리 (20px)
- **Primary:** 버튼 주황 바탕, 흰 글씨 19px 800, 높이 약 45~53px
- **Hover:** 더 진한 주황 (#D95700)
- **카카오:** 노랑 바탕, 진한 글씨, 주 버튼 옆에 둔다
- **머리글 작은 버튼:** 흰 바탕 + 선, 상담하기만 진한 주황

### Chips
- **Style:** 흰 바탕, 선, 16px 모서리, 14px 글씨
- **State:** 선택하면 초록 바탕 + 흰 글씨

### Tags
- 업종 태그는 초록 바탕 + 흰 글씨, 지역 태그는 모래 바탕 + 남색 글씨, 특징 `#태그`는 연한 초록 또는 연한 주황 바탕

### Cards / Containers
- **Corner Style:** 14px 안팎
- **Background:** 흰색
- **Shadow Strategy:** 평평함 (Elevation 참고)
- **Border:** 1px #EEE2CB

### Inputs / Fields
- **Style:** 흰 바탕, 베이지 선, 20px 모서리
- **Focus:** 초록 테두리

### Navigation
- 크림색 머리글에 로고, 언어, 로그인, 카카오 버튼. 내려가면 로고 · 검색 · 언어 한 줄로 얇아진다.

### 아래 상담 바 (업체 페이지)
- 화면 아래 고정. 큰 주황 "엉클데이에 상담하기" + 노랑 "카톡 상담". 업체 연락처로는 연결하지 않는다.

### 엉클 인증업체 배지
- 알약 모양 주황 배지에 반짝임. 인증업체에만 붙인다.

### 함께하는 곳 띠
- 둥근 사각 사진이 천천히 흐른다. 마우스나 손가락을 대면 멈추고, '움직임 줄이기' 설정이면 손으로 넘긴다.

## Do's and Don'ts

### Do:
- **Do** 크림 바탕(#FFF8E8)과 남색 글씨(#0E2843)를 유지한다.
- **Do** 한 화면의 가장 큰 행동은 상담 시작으로 보이게 한다.
- **Do** 새 큰 버튼은 13개 언어 390px에서 2줄 이하인지 확인한다.
- **Do** 사진이 없는 곳은 "사진 준비 중"이라고 표시한다.
- **Do** '직접 확인'이라는 말은 엉클 인증업체 설명에만 쓴다.

### Don't:
- **Don't** 작은 흰 글씨를 #F06000 이나 #FD6A00 위에 올리지 않는다.
- **Don't** 인증업체가 아닌 곳에 빛나는 효과나 배지를 붙이지 않는다.
- **Don't** 업체의 전화 · 카톡 · 잘로 연락 버튼을 만들지 않는다.
- **Don't** 허락받지 않은 사진, 지어낸 후기 · 평점 · 숫자를 넣지 않는다.
