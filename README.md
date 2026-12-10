# 감정 달력

하루 한 줄을 적으면, 그 날의 감정이 색이 됩니다.

> **English.** Mood Color Calendar is a privacy-first diary. You write one Korean sentence a day. A small on-device model labels the emotion (기쁨 joy, 평온 calm, 슬픔 sadness, 분노 anger, 불안 anxiety, 설렘 flutter) and its intensity, then paints the day. There is a month view, a GitHub-style year view, a trend chart, “this day last month,” search, and JSON export. Everything stays in IndexedDB. If the model file fails to load, a keyword dictionary takes over, and you can always correct the label.

[라이브 데모](https://lewis1106king.github.io/mood-color-calendar/) · `?demo=1` 을 붙이면 예시 기록이 열립니다.

![2026년 12월 감정 달력](docs/hero.png)

![한 줄을 적고, 한 해와 흐름을 보는 과정](docs/demo.gif)

## 무엇을 만드나

고등학생의 포트폴리오용으로, 개념은 단순하게 두고 실행은 제품처럼 맞췄습니다.

- 하루에 문장 하나. 미래 날짜는 열리지 않습니다.
- 감정 6가지와 세기(낮음, 보통, 높음). 확신 퍼센트를 보여주고, 다르면 직접 고칩니다. 고친 값은 그 날에 덮어 저장됩니다.
- 월간 달력, 기여 그래프처럼 생긴 한 해 보기, 감정 분포와 주별 흐름.
- 지난달 오늘, 문장 검색, JSON 내보내기/가져오기.
- 예시 기록으로 빈 달력을 먼저 둘러볼 수 있습니다.
- 설치 가능한 PWA. 글꼴과 모델 가중치를 앱 안에 넣어, 한 번 열리면 오프라인에서도 동작합니다.

## 아키텍처

```mermaid
flowchart TB
  subgraph device [이 브라우저]
    UI[React 화면]
    IDB[(IndexedDB)]
    CL[감정 분류]
    NET[문자/자모 n-gram 선형 모델]
    KW[키워드 사전]
  end
  UI --> CL
  CL --> NET
  CL -. 가중치를 못 열면 .-> KW
  UI <--> IDB
```

화면은 Vite + React + TypeScript strict + Tailwind CSS v4입니다. 기록 키는 날짜 문자열이고, 서버 계정은 없습니다. `public/model/emotion.onnx`는 학습된 연산 그래프이고, 브라우저의 `src/lib/model.ts`가 같은 MatMul, Add, Softmax, Sigmoid를 실행합니다. WASM 런타임이나 외부 모델 서버를 받지 않으려고 이렇게 나눴고, `training/verify_onnx.py`가 ONNX 결과와 브라우저 연산이 같은지 확인합니다.

## 모델을 고른 이유

공개된 한국어 감정 분류기는 대개 AI Hub 6분류(기쁨, 슬픔, 분노, 불안, 당황, 상처)입니다. 이 달력에 필요한 평온과 설렘이 없고, KoELECTRA급 체크포인트는 양자화해도 100MB 안팎입니다. 첫 화면에서 제3자 서버의 큰 모델을 받으면 프라이버시와 오프라인 목표가 깨집니다.

그래서 하루 한 줄에 맞춘 작은 모델을 직접 학습했습니다. 문장을 음절 1–3그램과 자모 1–3그램으로 쪼개 4096칸에 해시하고, 키워드 점수 6칸을 붙인 뒤 선형 분류기와 세기 헤드를 붙입니다. 자모로 풀면 `기뻤`과 `기쁘`처럼 활용이 달라도 비슷한 특징으로 모입니다. `않`과 `안 ` 부정은 그 앞뒤 글자의 특징을 뒤집습니다.

검증에서는 문장 묶음 전체를 떼어 내 선형 모델과 은닉층 48개짜리 신경망을 비교했습니다. 거시 F1이 선형 0.726, 신경망 0.737이라 더 단순한 선형을 골랐습니다. 그다음 키워드 분포를 얼마큼 섞을지 검증 세트에서만 골랐고, 섞는 비율 0.30이 검증 거시 F1 0.764로 가장 나았습니다. 고른 에폭 수보다 세기 헤드가 늦게 안정돼, 최종 가중치는 같은 구조로 학습 문장 전체를 18에폭 다시 맞췄습니다. 테스트, 도전, 예시 문장은 이 과정에 넣지 않았습니다.

학습 문장은 이 프로젝트를 위해 새로 썼습니다. AI Hub 말뭉치는 재배포 조건이 까다로워 넣지 않았습니다.

### 평가

숫자 출처는 `training/eval_report.json`입니다. 테스트 96문장은 학습 문장과 다른 일기이지만 같은 생활 단어를 씁니다. 공개 벤치마크가 아니라, 이 앱의 문장 분포에 대한 점수입니다.

| 구분 | 정확도 | 거시 F1 | 비고 |
| --- | --- | --- | --- |
| 테스트 96문장 | 0.969 | 0.968 | 최종 조합 |
| 키워드만, 걸린 문장 | 1.000 | 1.000 | 커버리지 52% |
| 도전 12문장 | 0.917 | 0.911 | 감정이 섞인 문장 |
| 예시 48문장 | 1.000 | 1.000 | 데모 달력 |

클래스별 테스트 F1은 기쁨 0.933, 평온 1.000, 슬픔 0.970, 분노 1.000, 불안 0.970, 설렘 0.938입니다. 세기 3단계를 맞힌 비율은 0.833, 평균 절대 오차는 0.104입니다.

키워드 사전은 절반만 건드리므로, 나머지 문장에서는 학습된 n-gram이 점수를 만듭니다. 한계도 분명합니다. `울고 싶을 만큼 좋아서 눈물이 났다`는 기쁨인데 슬픔으로 읽혔고 확신도 0.82였습니다. `별명으로 불린 순간 귀가 뜨거워졌다`는 설렘과 불안 사이에서 불안으로 기울었습니다. 한 문장에 감정이 겹치면 더 도드라진 쪽으로 기웁니다. 그래서 확신도를 보여주고, 사용자가 고친 감정을 그 날짜에 저장합니다. 고친 값으로 모델을 다시 학습시키지는 않습니다.

## 프라이버시

문장, 감정, 수정 기록은 IndexedDB `mood-color-calendar`에만 있습니다. 분석 도구도, 계정 서버도 없습니다. 모델 가중치와 Pretendard 글꼴은 이 사이트 파일로 제공되므로, 추론할 때 문장이 밖으로 나가지 않습니다. JSON 내보내기는 사용자가 직접 받는 백업입니다.

## 색

Daylio는 색과 얼굴을 같이 쓰고, Apple Health의 State of Mind는 불쾌에서 쾌로 밝기를 움직입니다. Toss와 Linear에서는 여백, 짧은 문장, 약한 그림자를 가져왔습니다.

감정 색은 Okabe–Ito 팔레트처럼 색각 이상에서도 밝기 차이가 남게 골랐습니다. 기쁨은 밝은 노랑, 설렘은 분홍, 평온은 청록, 분노는 주홍, 불안은 남보라, 슬픔은 어두운 남색입니다. 칸에는 한 글자(기, 설, 평, 불, 슬, 분)와 서로 다른 모양을 같이 둡니다. 한 해 보기에서는 감정 필터로 나머지를 흐리게 할 수 있습니다. 세기가 낮으면 색이 종이색에 섞여 옅어집니다.

밝은 종이색 `#f6f1e8`과 따뜻한 검정 `#14110f`를 쓰고, 밝게/어둡게/기기 설정을 기억합니다. 본문은 Pretendard, `word-break: keep-all`입니다. 움직임은 160–240ms이고 `prefers-reduced-motion`에서는 멈춥니다. 누르는 영역은 44px 이상을 기준으로 했습니다.

## 배운 점

큰 언어 모델을 브라우저에 넣는 것이 능사는 아니었습니다. 라벨이 제품과 다르고 용량이 크면, 작은 모델을 직접 만들고 검증 세트로 구조를 고르는 편이 이 앱에는 맞았습니다. 점수가 높아 보여도 테스트 문장이 학습과 같은 생활을 말하면 낙관적입니다. 그래서 섞인 감정 문장을 따로 보고, 틀릴 수 있음을 화면에 남겼습니다.

날짜는 UTC 문자열이 아니라 기기의 로컬 달력으로 끊어야 한국에서 하루가 밀리지 않습니다. 색만으로 감정을 말하면 색각 이상에서 평온과 분노, 설렘과 기쁨이 붙습니다. 글자와 모양을 같이 두는 쪽이 달력다웠습니다. 기록은 서버에 없기 때문에 백업 파일을 사용자가 직접 가져가게 했습니다.

## 실행

Node.js 20 이상.

```bash
npm install
npm run dev
```

개발 주소는 [http://localhost:5173/mood-color-calendar/](http://localhost:5173/mood-color-calendar/) 입니다. 예시만 보려면 `?demo=1`을 붙입니다.

```bash
npm run typecheck
npm test
npm run test:e2e
npm run build
```

모델을 다시 학습하려면 Python 3.12와 `training/requirements.txt`가 필요합니다. Colab에서는 `training/MoodColorCalendar.ipynb`를 엽니다.

```bash
python -m pip install -r training/requirements.txt
python training/train.py
python training/verify_onnx.py
```

GitHub Actions가 타입체크, 단위 테스트, ONNX 대조, Playwright 스모크를 돌리고, `main`에서는 GitHub Pages로 배포합니다. 사이트 경로는 `/mood-color-calendar/` 입니다.

## 크레딧

- 글꼴 [Pretendard](https://github.com/orioncactus/pretendard) 1.3.9, 길형진, SIL Open Font License. 라이선스 원문은 `src/fonts/OFL.txt`.
- 화면 참고: Daylio, Apple Journal과 Health State of Mind, Toss, Linear.
- 색 참고: Okabe–Ito의 색각 안전 팔레트. 따뜻한 종이 위에 맞게 밝기를 다시 잡았습니다.
- 스택: Vite, React, TypeScript, Tailwind CSS, Vitest, Playwright, ONNX.
- 학습 문장과 모델 가중치는 이 저장소에서 만들었습니다. MIT.
