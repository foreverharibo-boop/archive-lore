// Archive Lore — AGPL-3.0-only. UI guidance, never inserted into AI prompts.
import { SELECTION_FOCUS } from './lore-selection-focus.js';
export const HELP = {};
const add = (keys, text) => { for (const key of keys.split(' ')) HELP[key] = text; };
add('stmb-profile-select stmb-profile-select-advanced al-quick-profile', '기억 수집에 사용할 설정 묶음을 선택합니다. 수집 프롬프트·제목 양식·AI 연결 등이 함께 바뀝니다. 실리태번의 RP용 AI 연결 프로필과는 별개입니다.');
add('al-native-connection al-home-connection', '현재 수집 프로필에 사용할 AI 연결입니다. 홈 화면과 수집 프로필 편집창은 같은 설정을 바꾸며, 선택한 값은 현재 수집 프로필에 저장됩니다. RP용 연결은 바꾸지 않으며, 별도 AI를 지정한 사이드는 해당 설정을 따릅니다.');
add('stmb-profile-name stmb-new-profile-name-advanced', '여러 수집 설정을 구분할 이름입니다. 예: 짧은 사건 요약, 자세한 요약. 이름만 바꿔도 저장된 기억 내용이나 AI 모델이 바뀌지는 않습니다.');
add('stmb-profile-preset', '대화를 어떤 기준과 양식으로 기억에 남길지 정하는 프롬프트입니다. AI 연결 프로필은 누가 작성할지, 이 설정은 어떻게 작성할지를 정합니다.');
add('stmb-profile-temperature', 'AI가 표현과 내용 선택을 얼마나 다양하게 할지 조절합니다. 낮으면 비교적 일정하고 높으면 다양해지는 경향이 있지만, 낮춘다고 사실 오류가 없어지지는 않습니다.');
add('stmb-profile-api', '직접 연결을 구성할 때 사용할 API 제공자를 선택합니다. 저장된 AI 연결 프로필을 지정했다면 그 프로필의 연결이 우선합니다.');
add('stmb-profile-model', '직접 연결에서 사용할 정확한 모델 ID입니다. 화면의 별명과 API 모델 ID는 다를 수 있습니다. 저장된 AI 연결 프로필을 사용하면 그곳의 모델을 우선하므로 직접 입력할 필요가 없습니다.');
add('stmb-profile-endpoint', '직접 연결할 API 주소입니다. 제공자가 안내한 주소를 사용합니다. 저장된 연결 프로필을 사용하면 그 프로필의 주소와 인증 설정을 따릅니다.');
add('stmb-profile-apikey', '직접 연결에서 AI 호출에 사용할 API 키입니다. 임베딩 키와는 역할이 다릅니다. 저장된 실리태번 연결 프로필을 사용하면 그 연결에 설정된 인증을 이용합니다.');
add('stmb-profile-custom-connection-profile', '직접 연결의 Custom API에서 사용할 저장된 연결을 선택합니다. 해당 연결의 주소와 인증을 사용합니다. 일반적인 설정은 위쪽의 AI 연결 프로필 선택으로 할 수 있습니다.');
add('stmb-profile-use-chat-completion-service', '실리태번의 Chat Completion 요청 서비스를 통해 호출합니다. 저장된 프리셋과 연결 처리를 활용하는 고급 옵션입니다. 아카이브 로어의 명시적 AI 연결 프로필을 고르면 해당 서비스로 요청합니다.');
add('stmb-profile-chat-completion-preset', 'Chat Completion 서비스에서 사용할 프리셋입니다. 기억을 요약하는 프롬프트 양식과는 다른 생성 설정 묶음입니다. 명시적 연결 프로필을 쓰면 그 프로필에 저장된 프리셋이 연결에 사용됩니다.');
add('stmb-profile-reverse-proxy', '직접 연결 요청에서 리버스 프록시 사용 여부를 정합니다. 일반적인 저장된 연결 프로필 선택과는 별도의 고급 연결 설정입니다. 사용 중인 연결 방식에 맞을 때만 켜세요.');
add('stmb-profile-skip-structured-output', 'API에 구조화된 JSON 응답 형식을 강제하지 않습니다. 해당 기능을 지원하지 않는 API에서 사용합니다. 꺼서 형식을 강제해도, 켜서 프롬프트에만 맡겨도 결과에는 메모리북이 읽을 title·content·keywords가 필요합니다.');
add('stmb-profile-use-group-specific-prompts', '그룹 채팅에서 그룹 전체 기억과 개별 인물 기억에 서로 다른 프롬프트를 사용합니다. 일반 수집 프롬프트 하나로 충분하면 끌 수 있습니다.');
add('stmb-profile-group-preset', '그룹 전체의 사건을 요약할 때 사용할 프롬프트입니다. 그룹 전용 프롬프트 사용이 켜져 있을 때 적용됩니다.');
add('stmb-profile-character-preset', '그룹 채팅의 특정 인물 중심 기억에 사용할 프롬프트입니다. 그룹 전체 요약과 관점·기록 범위를 다르게 설정할 수 있습니다.');
add('stmb-profile-title-format-select stmb-title-format-select', '저장되는 로어북 항목의 제목 양식입니다. 아카이브 로어 양식은 [번호] 작중 날짜 · 영어 사건 제목이며, 날짜를 모르면 생략하도록 지시합니다. 기존 {{date}}는 작중 날짜가 아니라 실제 생성 날짜입니다. 기존 항목은 자동으로 이름이 바뀌지 않습니다.');
add('stmb-profile-custom-title-format stmb-custom-title-format', '직접 제목 양식을 작성합니다. {{title}}은 AI가 만든 제목, {{scene}}은 수집 구간입니다. [000]은 번호 자리이고 [[000]]은 대괄호까지 남깁니다. {{date}}·{{time}}은 현실의 생성 날짜·시간입니다.');
const activation='실리태번 기본 로어북 발동 방식을 지정합니다. 🔵 상수는 키워드 없이 활성화 대상, 🟢 일반은 키워드 조건, 🔗 벡터는 벡터 검색용 표시입니다. 🔗를 고르는 것만으로 임베딩 API가 실행되거나 임베딩이 완료되지는 않습니다. 아카이브 검색·주입 설정은 별도로 적용됩니다.';
add('stmb-profile-const-vect stmb-summary-entry-const-vect stmb-sp-lb-mode',activation);
add('stmb-profile-position stmb-summary-entry-position stmb-sp-lb-position', '실리태번 기본 로어북 주입에서 내용을 어느 위치에 넣을지 정합니다. Char는 캐릭터 설명, EM은 대화 예시, AN은 작가 노트의 앞뒤입니다. Outlet은 지정한 출력 지점을 사용합니다. 수집할 메시지 범위를 뜻하지 않습니다.');
add('stmb-profile-outlet-name stmb-summary-entry-outlet-name stmb-sp-lb-outlet-name', '삽입 위치를 Outlet으로 선택했을 때 사용할 이름입니다. 해당 이름의 월드인포 Outlet 매크로를 프롬프트에 배치해야 그곳으로 내용이 들어갑니다. 일반 삽입 위치에서는 필요하지 않습니다.');
add('order-mode stmb-sp-lb-order-auto stmb-sp-lb-order-manual stmb-arc-order-mode', '로어북 항목의 삽입 순서 값을 정합니다. 자동은 기억 번호를 이용하고, 수동은 입력한 값을 사용합니다. 역순은 큰 시작 값에서 내려가며, 이 화면에서는 Outlet과 함께 사용하도록 안내합니다.');
add('stmb-profile-order-value stmb-arc-order-value stmb-sp-lb-order-value', '수동으로 지정할 로어북 삽입 순서 값입니다. 기억의 중요도 점수나 검색 유사도 점수가 아닙니다. 같은 위치의 항목 배치와 실리태번 기본 예산 우선순위에 영향을 줍니다.');
add('stmb-profile-reverse-start stmb-arc-reverse-start', '역순 삽입 번호의 시작 값입니다. 새 기억에 번호가 붙을 때 이 기준에서 내려갑니다. 대화 시작 번호와는 관계없습니다.');
add('stmb-profile-prevent-recursion stmb-summary-entry-prevent-recursion stmb-sp-lb-prevent', '이 항목이 불려와도, 본문의 키워드로 다른 로어북 항목을 연달아 부르지 않게 합니다. 예: 병원 방문 기억 속 의사 이름 때문에 의사 설명까지 불러오는 연결을 막습니다. AI 질문 검색과는 별개입니다.');
add('stmb-profile-delay-recursion stmb-summary-entry-delay-recursion stmb-sp-lb-delay', '대화를 처음 검색하는 단계에서는 이 항목을 제외하고, 다른 항목이 불려온 뒤 재귀 검색 단계에서 검사합니다. 단순히 응답을 몇 초 늦추는 옵션이 아닙니다. 실리태번의 재귀 검색 설정도 관련됩니다.');
add('stmb-convert-existing-recursion', '새 기억뿐 아니라 이미 저장된 메모리북 기억의 재귀 옵션도 현재 설정에 맞추는 기능입니다. 기존 항목의 발동 방식이 달라질 수 있으므로 새 항목만 설정하려면 끄세요.');
add('stmb-sp-lb-ignore-budget', '이 사이드 항목을 실리태번 기본 로어북 토큰 예산 계산에서 제외하는 옵션입니다. 내용을 무료로 전달한다는 뜻이 아니며, 실제 모델 입력에는 여전히 토큰을 사용합니다.');
add('stmb-manual-mode-enabled', '채팅에 연결된 책 대신 메모리용 로어북을 직접 지정합니다. 여러 채팅이 같은 책을 사용하면 기억이 함께 저장될 수 있으므로 저장 대상을 확인하세요.');
add('stmb-manual-lorebook-select', '기억을 저장할 로어북을 고릅니다. 연결 대상을 바꾸는 기능이며, 기존 책의 내용을 새 책으로 이동하거나 삭제하는 기능은 아닙니다.');
add('stmb-auto-create-lorebook', '연결된 저장용 로어북이 없을 때 새 책을 만들고 연결합니다. 이미 지정한 책이 있으면 그 책을 사용합니다.');
add('stmb-lorebook-name-template', '자동 생성할 로어북의 이름 양식입니다. {{char}}는 캐릭터, {{user}}는 사용자, {{chat}}은 채팅 이름으로 바뀝니다. 기억 항목 하나의 제목 양식과는 다릅니다.');
add('stmb-narrator-mode-enabled', '실제 선택한 캐릭터와 별도로 메모리북용 인물 이름과 책 구성을 관리하는 모드입니다. 일반 캐릭터 채팅이라면 반드시 켤 필요는 없습니다.');
add('stmb-narrator-character-name stmb-narrator-edit-name', '내레이터 모드에서 사용할 메모리북 인물 이름입니다. 실제 실리태번 캐릭터 카드의 이름을 고치는 항목은 아닙니다.');
add('stmb-narrator-book stmb-narrator-edit-book', '내레이터 모드의 해당 인물 기억에 사용할 책입니다. 다른 인물의 책과 섞이지 않도록 대상을 확인하세요.');
add('stmb-character-aware-memories', '그룹 채팅에서 인물 구분을 기억 생성에 반영합니다. 끄면 공유 사건을 중심으로 처리하며, 그룹 전용 사이드 세트 사용 여부는 별도로 정합니다.');
add('stmb-auto-accept-group-participants stmb-group-participants-auto', '그룹 수집 시 감지한 참여 인물 선택을 자동으로 받아들이는 옵션입니다. 인물 선택을 매번 검토하고 싶다면 끄세요.');
add('stmb-use-separate-group-side-prompts', '그룹 채팅과 1:1 채팅에 서로 다른 기본 사이드 세트를 사용합니다. 인물별 기억 수집 옵션과 독립적이므로 필요한 기능만 켤 수 있습니다.');
add('stmb-default-group-side-prompt-set stmb-default-solo-side-prompt-set', '해당 채팅 종류에서 기본으로 실행할 사이드 항목 묶음입니다. 채팅에서 명시적으로 선택한 세트가 있으면 그 선택을 따릅니다. 세트 안에서도 켜진 항목과 실행 조건을 확인하세요.');

add('stmb-default-memory-count stmb-context-memories-advanced stmb-sp-prev-mem-count', 'AI가 새 기록을 작성할 때 참고할 이전 기억의 개수입니다. 최근 채팅 메시지 개수와는 다릅니다. 늘리면 앞뒤 맥락을 더 볼 수 있지만 입력 토큰과 비용이 늘어날 수 있습니다.');
add('stmb-max-tokens', '기억 작성 AI가 답으로 생성할 수 있는 출력 토큰 상한입니다. 0은 실리태번 Chat Completion 설정을 따릅니다. 너무 작으면 JSON이나 요약이 중간에 끊길 수 있습니다. RP에 넣는 기억의 최종 주입 토큰 상한과는 별개입니다.');
add('stmb-token-warning-threshold', '수집 요청이 이 토큰 규모를 넘을 것으로 예상되면 경고하는 기준입니다. 모델의 실제 컨텍스트 한도를 늘려주는 설정은 아닙니다. 긴 대화는 나누어 수집할 수 있습니다.');
add('stmb-show-memory-previews', '생성된 기억이나 사이드 결과를 저장 전에 확인합니다. 확인창에서 검토·편집·재시도를 할 수 있습니다. 끄면 검토 단계를 줄이지만 결과를 직접 확인할 기회도 줄어듭니다.');
add('stmb-show-consolidation-previews', '여러 기억을 묶은 통합 결과를 저장 전에 검토합니다. 개별 기억 수집 미리보기와 별도로 설정합니다.');
add('stmb-refresh-editor', '기억 저장 후 로어북 편집 화면을 새로 반영합니다. 저장 성공 여부와는 별개의 화면 갱신 설정입니다.');
add('stmb-show-notifications', '일반 진행·성공 알림을 켜거나 끕니다. 오류·경고·복구 안내는 항상 표시됩니다. 수집 완료창과 저장 전 미리보기는 이 설정과 별개로 유지됩니다.');
add('stmb-show-floating-clip-button', '대화 문구를 선택했을 때 클립 저장 버튼을 보여줍니다. 클립은 선택한 문구를 기록하는 기능으로, AI가 전체 장면을 요약하는 기억 수집과 다릅니다.');
add('stmb-memory-boundary-mode', '어디까지 수집했는지 대화 경계선·이동 버튼 등으로 표시합니다. 표시 방식을 바꾸는 것이며 저장된 마지막 수집 위치를 변경하지 않습니다.');
add('stmb-allow-scene-overlap', '이미 처리한 구간과 겹치는 범위를 다시 수집할 수 있게 합니다. 재수집할 때 유용하지만 동일한 사건이 중복 저장될 수 있습니다. 원본 항목을 자동으로 대체하는 설정은 아닙니다.');


add('stmb-postpone-messages', '자동 수집을 지금 진행하지 않고 추가 메시지가 더 쌓일 때까지 미룹니다. 이미 저장된 기억을 삭제하는 동작은 아닙니다.');
add('stmb-auto-hide-mode', '숨기지 않음 / 마지막 기억까지 전부 숨김 / 방금 수집한 구간만 숨김 중 선택합니다. 숨김은 삭제가 아니지만 일반 RP 요청에서 제외됩니다. 최근에 남길 메시지 수와 함께 적용하며, 다시 수집하려면 숨김 해제 옵션을 확인하세요.');
add('stmb-unhidden-entries-count keepMessages', '자동 숨기기에서 최근 메시지를 몇 개 남겨둘지 정합니다. 숫자가 크면 원문 대화가 더 많이 보존되어 전달될 수 있습니다. 마지막 수집 위치 자체를 바꾸지는 않습니다.');
add('stmb-unhide-before-memory', '일반 기억 수집 전에 선택 구간에 /unhide를 실행해 숨긴 메시지도 읽습니다. 숨김 상태를 실제로 해제합니다. 수집 후 숨기기는 자동 숨기기 설정을 따릅니다.');
add('stmb-copy-memory-books-on-branch', '채팅을 분기할 때 메모리북 복사본을 만들어 분기별 기억을 분리하는 옵션입니다. 책을 공유하는 방식과 달리 복사본이 늘어날 수 있습니다.');
add('stmb-auto-rollback-enabled', '채팅을 되돌릴 때 메모리북 기록도 함께 정리하는 자동 되돌리기를 사용합니다. 아래 옵션에 따라 기억 삭제·사이드 복원·수집 위치 변경이 함께 일어날 수 있습니다.');
add('stmb-auto-rollback-branches', '자동 되돌리기 처리를 채팅 분기 상황에도 적용하는 옵션입니다. 분기의 책 복사 설정과 함께 확인하세요.');
add('stmb-auto-rollback-delete-last-memory', '자동 되돌리기에서 해당하는 마지막 기억 항목도 삭제하도록 합니다. 대화만 되돌리고 기억은 남기면 이후 내용이 섞일 수 있지만, 이 옵션은 실제 저장 항목을 변경합니다.');
add('stmb-auto-rollback-restore-side-prompts', '자동 되돌리기에서 사이드 기록을 이전 상태로 복원합니다. 관계·약속 상태 등이 되돌린 대화 이후의 상태로 남지 않도록 하는 옵션입니다. 복원 가능한 기록이 필요합니다.');
add('stmb-auto-rollback-update-last-processed', '자동 되돌리기 후 마지막 수집 위치도 조정합니다. 다음 수집 시작점에 영향을 줍니다. 로어북에서 항목을 수동 삭제하는 것과 자동 되돌리기는 다릅니다.');
add('stmb-use-regex', '선택한 정규식으로 AI에게 보낼 내용이나 응답을 치환합니다. 선택된 스크립트는 실리태번의 일반 활성화 여부와 별개로 실행될 수 있으므로 목록을 확인하세요.');
add('stmb-regex-incoming', 'AI가 돌려준 결과에 적용할 정규식입니다. JSON 괄호나 필드명을 바꾸면 파싱이 실패할 수 있습니다. 번역 기능이 아니라 문자열 치환입니다.');
add('stmb-regex-outgoing', 'AI에게 보내기 전에 적용할 정규식입니다. 원문이나 프롬프트의 필요한 정보를 지우지 않도록 주의하세요.');
add('stmb-override-settings-advanced', '이번 수집에 현재 실리태번의 연결·모델·온도 설정을 반영하는 기존 메모리북 옵션입니다. 아카이브 로어의 별도 AI 연결 프로필을 지정했다면 그 모델 선택이 우선합니다.');
add('stmb-effective-prompt-advanced stmb-pm-prompt', '기억 수집 AI가 따를 지시문입니다. 무엇을 남길지와 요약 양식을 편집합니다. 메모리북이 읽을 JSON 결과 형식은 유지해야 하며, 여기에 쓴 내용이 RP 캐릭터의 대답 프롬프트를 직접 바꾸지는 않습니다.');
add('stmb-pm-display-name stmb-apm-display-name', '프롬프트 목록에 표시할 이름입니다. 저장된 내용이나 사용하는 AI 모델은 이름만 바꿔서는 변경되지 않습니다.');
add('stmb-apm-prompt', '여러 기억을 통합할 때 AI가 따를 지시문입니다. 일반 장면 수집 프롬프트와 용도가 다르며, 통합에 필요한 출력 형식과 원본 기억 식별 정보는 유지하세요.');
add('stmb-apm-default', '기본으로 사용할 통합 프롬프트를 선택합니다. 다른 프롬프트나 기존 기억을 삭제하는 동작은 아닙니다.');
add('stmb-consolidation-lorebook stmb-compaction-lorebook-select stmb-combine-lorebook stmb-clip-review-book', '이번 기억 관리 작업에 사용할 로어북을 선택합니다. 다른 채팅의 책을 고르면 그 책의 기억을 대상으로 작업하므로 이름을 확인하세요.');
add('stmb-arc-preset', '이번 기억 압축에 사용할 프롬프트입니다. 선택한 기억을 어떤 방식으로 묶을지 결정합니다. 수집용 프롬프트와 혼동하지 마세요.');
add('stmb-arc-maxpass', '압축 AI 요청 한 번에 검토할 원본 항목 수의 상한입니다. 대화 메시지 개수가 아닙니다. 항목이 길면 토큰 예산 때문에 실제로는 더 적게 처리할 수 있습니다.');
add('stmb-arc-token', '압축 요청의 자료를 묶을 때 사용하는 토큰 예산입니다. 최종 RP 주입 상한이나 결과 요약의 정확한 길이를 뜻하지 않습니다. 원본이 길면 나누어 처리됩니다.');
add('stmb-arc-maxpasses', '남은 항목을 이어서 처리할 최대 횟수입니다. 항목을 모두 처리하면 일찍 끝납니다. 같은 내용을 반복 요약하는 횟수는 아니며, 응답 형식 오류를 복구하는 재요청은 별도입니다.');
add('stmb-arc-disable-originals stmb-combine-disable', '새 통합 결과를 저장할 때 원본 항목을 비활성화합니다. 삭제와는 다르지만 원본의 발동 상태가 바뀝니다. 결과를 검토한 뒤 원본을 보존할지 결정하세요.');
add('stmb-sp-archive-search', '켜면 이 사이드로 만든 기록을 아카이브 검색·주입 후보에 포함합니다. 꺼도 생성·갱신·열람은 계속할 수 있습니다. 이미 저장된 기록에도 적용되며, 실리태번 기본 로어북 발동 설정은 바꾸지 않습니다.');
add('stmb-sp-enabled', '이 사이드 항목을 사용할지 정합니다. 끄면 설정된 자동 실행 대상에서 제외됩니다. 기존 로어북 기록 자체를 삭제하는 기능은 아닙니다.');
add('stmb-sp-name stmb-sp-set-name', '사이드 항목 또는 세트의 이름입니다. 세트는 여러 사이드 프롬프트를 묶어 선택하는 단위이며, 각 항목의 기록 내용은 별도로 저장됩니다.');
add('stmb-sp-prompt', '이 사이드가 관리할 사실과 갱신 기준입니다. 예: 약속의 예정·이행·취소 상태만 갱신합니다. 일반 사건 요약을 반복하기보다 기존 사실을 보존하고 변화에 집중하도록 작성하세요.');
add('stmb-sp-response-format', '로어북에 저장될 결과의 양식입니다. 이관한 아카이브 로어의 기본은 사람이 읽는 영어 기록이며, JSON 변경 목록을 넣지 않습니다. 직접 다른 형식으로 바꾸면 기본 평문 검사도 적용되지 않을 수 있습니다.');
add('stmb-sp-trg-aftermem', '기억을 수집한 뒤 이 사이드도 실행합니다. 수집에 사용한 대화와 기존 사이드 기록을 바탕으로 갱신하며, 사이드별 AI 호출이 추가될 수 있습니다.');
add('stmb-sp-trg-interval', '기억 수집 버튼과 별개로 메시지 간격에 따라 이 사이드를 실행합니다. 수집할 때만 함께 갱신하고 싶다면 ‘메모리 후’ 조건을 사용하세요.');
add('stmb-sp-interval', '메시지 간격 실행에서 기다릴 메시지 수입니다. 숨김 여부와 실행 조건에 따라 보이는 대화 수를 기준으로 처리합니다. 자동 기억 수집 간격과는 별개의 값입니다.');
add('stmb-sp-trg-manual', '/sideprompt 명령으로 이 항목을 수동 실행할 수 있게 합니다. 이 체크만으로 매 수집 뒤 자동 실행되는 것은 아닙니다.');
add('stmb-sp-override-enabled', '이 사이드에 기본 수집 프로필 대신 별도 프로필을 사용합니다. 켜면 홈에서 선택한 수집 AI와 다른 AI로 실행될 수 있습니다.');
add('stmb-sp-override-index stmb-clip-review-profile', '해당 작업에 사용할 별도 메모리북 프로필입니다. 선택한 프로필에 연결된 AI와 생성 설정을 사용합니다. 실리태번의 RP 활성 모델과 같을 필요는 없습니다.');
add('stmb-sp-versioning-enabled', '사이드 기록의 버전 관리 기능을 사용합니다. 이 스위치와 항목별 ‘모든 버전 저장’을 함께 확인하세요. 꺼져 있으면 새 버전을 만들지 않고 최신 기록을 갱신하는 방식입니다.');
add('stmb-sp-save-all-versions', '이 사이드의 이전 버전을 남길지 정합니다. 켜면 과거 상태를 확인하기 좋지만 기록 수가 늘어납니다. 전체 버전 관리가 켜져 있어야 새 버전 저장이 적용됩니다.');
add('stmb-sp-max-concurrent', '동시에 실행할 사이드 AI 요청 수의 상한입니다. 6이면 최대 여섯 개를 동시에 처리할 수 있다는 뜻이며, 사이드 항목을 여섯 개만 저장한다는 뜻은 아닙니다. 속도 제한 오류가 나면 낮출 수 있습니다.');
add('stmb-sp-after-memory-set-mode', '기억 수집 후 어떤 사이드 묶음을 실행할지 정합니다. 세트를 쓰면 그 세트에 포함된 항목과 실행 조건을 따르고, 개별 방식은 항목별 조건을 따릅니다.');
add('stmb-sp-lb-entry-title-override', '이 사이드가 저장될 로어북 항목의 제목입니다. 기존 항목을 찾고 갱신할 때도 제목이 관련되므로, 변경하면 다른 항목이 생길 수 있습니다.');
add('stmb-sp-lb-entry-keywords stmb-clip-keywords stmb-preview-keywords stmb-regeneration-keywords stmb-arc-field-keywords', '실리태번 기본 로어북에서 사용할 키워드입니다. 해당 발동 방식과 조건에 따라 검사합니다. 검색 태그나 임베딩 벡터와는 다른 값이며, 키워드만 넣는다고 임베딩이 만들어지지는 않습니다.');


add('stmb-clip-entry-select', '새 결과를 반영할 기존 로어북 항목입니다. 내용을 추가·교체하는 대상이 될 수 있으므로 저장 전 제목과 본문을 확인하세요.');
add('range-start', '읽을 첫 메시지의 번호입니다. 화면의 #번호를 입력하며 첫 메시지는 #0입니다. 예: #99까지 요약했다면 다음 시작은 100입니다.');
add('range-end', '읽을 마지막 메시지의 번호입니다. 끝 번호도 포함합니다. 시작 100, 끝 119이면 총 20개 메시지입니다. 사용자와 캐릭터 메시지를 각각 셉니다.');
add('range-interval', '긴 구간을 몇 개 메시지씩 나눠 수집할지 정합니다. 예: 100개 메시지를 20개씩 나누면 다섯 구간입니다. 각 구간에 AI 호출이 발생할 수 있으며, 숨긴 메시지는 일반 수집의 숨김 해제 옵션을 따릅니다.');
add('stmb-compaction-prompt-template', '이 작업에 사용할 AI 지시 양식입니다. 압축은 기존 항목을 더 짧게 다듬습니다. 원문에 없는 사실을 추가하지 않도록 작성하세요.');
add('stmb-clip-template-text', '선택 문구로 클립을 만들 때 사용할 양식입니다. 기억 요약 프롬프트나 RP 프롬프트와 별도로 관리됩니다.');
add('stmb-clip-headline stmb-preview-title stmb-regeneration-title stmb-regeneration-final-title stmb-arc-field-title', '저장될 항목의 제목입니다. 본문의 사실을 바꾸는 설정이 아니며, 번호·날짜·사건 이름이 맞는지 확인하세요.');
add('stmb-clip-text stmb-clip-current-content stmb-clip-updated-preview stmb-clip-template-preview stmb-compact-content stmb-preview-content stmb-regeneration-content stmb-arc-field-summary', '저장하거나 검토할 기록 본문입니다. 인물·날짜·부정 표현·약속의 완료 여부가 원문과 맞는지 확인하세요. 이 화면을 보는 것과 최종 저장을 승인하는 것은 별개입니다.');
add('stmb-corrected-raw stmb-arc-corrected-raw', 'AI가 반환한 잘못된 JSON을 직접 고치는 입력창입니다. 필요한 필드와 쉼표·따옴표를 유지해야 합니다. 사실 내용을 임의로 추가하지 말고 원래 응답과 대화를 확인하세요.');
add('stmb-jobs-dismiss-topinfobar-notice', '작업 알림의 표시를 닫는 옵션입니다. 생성 중인 AI 요청을 취소하거나 저장된 결과를 삭제하는 동작과는 다릅니다.');
add('enabled', '아카이브 검색·주입을 사용할지 정합니다. 끄면 이 검색 경로를 사용하지 않으며, 저장된 로어북 기억 자체가 삭제되는 것은 아닙니다.');
add('profile', '기본 검색 AI 연결 프로필입니다. 별도의 검색 프로필을 지정하지 않으면 이 연결로 질문 생성·기억 선별을 합니다. 기억 작성 AI는 홈의 수집 프로필에서 따로 선택합니다.');
add('searchProfile', '질문 생성과 기억 선별에 사용할 AI 연결 프로필입니다. 일반 임베딩 모드는 질문 생성·선별 AI를 사용하지 않습니다. 기억을 작성하는 AI와 다른 연결을 지정할 수 있습니다.');
add('embeddingProvider', '기억을 검색용 숫자 벡터로 바꿀 임베딩 API 제공자입니다. Google AI Studio, Vertex AI Express, NanoGPT는 각각 해당 키를 사용합니다. NanoGPT는 임베딩 모델 ID를 직접 선택하거나 입력할 수 있습니다. 기억을 요약하는 AI 연결과 별개입니다.');
add('embeddingKey', '선택한 제공자의 임베딩 API 키입니다. 기억 요약·질문 생성 모델을 선택하는 칸이 아닙니다. 키를 넣은 뒤 임베딩 연결 확인으로 연결을 점검할 수 있습니다.');
add('embeddingModel', '임베딩 벡터를 생성할 모델입니다. 기존 벡터와 모델이 달라지면 같은 공간에서 비교할 수 없으므로 재임베딩이 필요할 수 있습니다.');
add('embeddingUrl', 'OpenAI 호환 임베딩 API의 주소입니다. 일반 채팅 생성 주소와 임베딩 주소를 혼동하지 마세요. 기존 호환 API 설정에서 사용합니다.');
add('embeddingVertexProjectId embeddingVertexRegion', 'Vertex 임베딩 요청에 사용할 프로젝트와 리전 정보입니다. 사용하는 Google Cloud 연결 방식에 맞춰 입력합니다. AI Studio 연결에는 이 필드가 필요하지 않습니다.');
add('mode', '대화로 검색: 최근 대화로 후보를 찾고 AI가 선별합니다. 질문으로 검색: AI가 필요한 과거 정보의 질문을 만든 뒤 검색·선별합니다. 일반 임베딩: 질문 생성·선별 AI 없이 벡터 검색 결과를 사용합니다.');
add('recentCount', '기억 검색에 참고할 최근 메시지 개수입니다. 사용자 1개와 캐릭터 1개는 합쳐서 2개입니다. 수집할 구간이나 실리태번 기본 로어북 스캔 깊이와는 별개입니다.');
add('simulationEnabled', '시뮬레이션 매니저 전용 요청을 감지했을 때만 기억을 검색합니다. 첫 전송·첫 답변 재생성은 요청 1개, 이어쓰기는 직전 답변 1개, OOC 이어쓰기·시뮬 RP는 직전 답변과 이번 입력 최대 2개를 참고합니다. 본채팅 참고 개수와 다른 quiet 생성에는 영향을 주지 않습니다. 기억 검색·주입도 켜져 있어야 하며, 서버 실행 시 서버 플러그인 0.3.25 이상이 필요합니다.');
add('injectionTokens', '검색 후 RP 답변에 전달할 기억의 최종 토큰 예산입니다. 많이 읽고 검토하더라도 실제로 넣는 양은 이 예산에 맞춥니다. 기억 수집 AI의 응답 토큰 상한과는 다릅니다.');
add('generousRecall', '대화로 검색·질문으로 검색에서 처음부터 관련 사건·감정의 이유·취향·약속 등 배경까지 넉넉하게 고릅니다. 선택한 원문을 토큰 상한 안에서 가능한 만큼 담으며, 덜 찼다고 후보를 늘리거나 추가 검토하지 않습니다. 문장별 포함·제외 이유도 요청하지 않습니다. 일반 임베딩에는 적용되지 않습니다.');
for(const item of SELECTION_FOCUS)add('selectionFocus.'+item.id,item.help+' 현재 질문에 관련된 기억 검색·선별과 답변 안내에 적용합니다. 안내도 주입 토큰 상한에 포함되며, 아무것도 선택하지 않으면 기존 방식으로 동작합니다.');
add('candidateCount', '검색으로 우선 가져올 기억 구간 후보 수입니다. 후보 전부가 최종 주입되는 것은 아닙니다. 늘리면 찾을 기회가 많아지지만 검토량·시간·비용이 늘어날 수 있습니다.');
add('batchSize', '한 번의 기억 수집에서 처리할 메시지 수입니다. 최근 대화를 읽어 검색하는 개수와는 다릅니다. 개편된 수집은 메모리북의 범위·자동 수집 설정을 사용합니다.');
add('keywordActivation', '아카이브가 검색하는 책에만 적용됩니다. 켜면 해당 책의 항목도 기존 키워드로 발동할 수 있고, 끄면 선택 주입 항목은 아카이브가 골라서 넣습니다. 아카이브 검색 대상이 아닌 책은 기존 키워드 설정대로 작동합니다. 상시 주입 항목을 끄는 설정은 아닙니다.');
add('serverEnabled', '검색·선별·임베딩을 별도 서버 플러그인으로 실행합니다. 설치·연결이 필요한 선택 기능입니다. 메모리북 기억 수집·사이드는 브라우저에서 실행되며, 실리태번 서버 자체가 종료되면 서버 작업도 계속할 수 없습니다.');
add('autoCollect', '미수집 대화가 기준에 도달하면 자동 수집합니다. 개편된 메모리북 수집 경로의 자동화 설정과 구분하세요. AI 호출이 자동 발생할 수 있습니다.');
add('sideEnabled side-enabled', '기억 수집과 함께 사이드 상태를 갱신할지 정합니다. 꺼도 기존 사이드 기록은 삭제되지 않습니다. 항목별 활성화와 실행 조건도 확인하세요.');
add('side-title', '이 사이드 항목을 구분할 이름입니다. 관계·약속·취향처럼 관리할 주제를 알아보기 쉽게 적습니다.');
add('side-prompt', '이 사이드가 기록할 주제와 변경 기준입니다. 기존 사실은 유지하고 대화에서 확인된 변화만 반영하도록 작성하세요.');
add('prompt.questions', '최근 대화에서 어떤 과거 정보가 필요한지 질문을 만드는 AI 지시입니다. 질문으로 검색 모드에서 사용하며, 찾기 전에 답을 지어내도록 작성하지 마세요.');
add('prompt.select', '검색 후보 중 다음 답변에 필요한 원문을 고르는 AI 지시입니다. 대화로 검색과 질문으로 검색에 사용합니다. 새로운 사실을 쓰는 대신 인물·대상·조건을 구분할 충분한 원문을 선택하게 합니다.');
add('prompt.collect', HELP['stmb-effective-prompt-advanced']);
add('prompt.sides', '여러 사이드 항목이 함께 따르는 공통 기록 지침입니다. 개별 주제의 기준과 저장 결과 형식이 서로 충돌하지 않도록 작성하세요.');

add('autoEmbed', '기본값은 켜짐입니다. 검색·주입 기능이 켜져 있고 임베딩 연결이 준비되어 있으면, 연결된 로어북 저장·수정 후 작업이 끝났을 때 변경된 내용을 임베딩합니다. 상수 항목은 항상 주입되므로 임베딩 대상에서 제외합니다. 기존 누락분이나 실패한 항목은 ‘남은 임베딩’으로 처리합니다. 끄면 자동으로 실행하지 않습니다. 임베딩 API 비용이 발생할 수 있으며, 기억을 다시 요약하지는 않습니다.');


add('stmb-clip-activation', activation);
add('stmb-compaction-request-profile-select stmb-compaction-profile-select', '이 작업에 사용할 메모리북 프로필입니다. 선택한 프로필의 AI 연결로 압축을 요청합니다. RP의 활성 연결이나 기억 수집의 기본 프로필을 바꾸는 선택은 아닙니다.');
add('stmb-sp-set-item-prompt', '이 세트의 해당 순서에서 실행할 사이드 프롬프트입니다. 같은 프롬프트를 여러 줄에 넣어 서로 다른 인물이나 주제를 지정할 수도 있습니다.');
add('stmb-sp-set-item-label', '세트 안에서 이 실행 항목을 구분하는 별명입니다. 비워도 됩니다. 원래 사이드 프롬프트의 이름이나 본문을 수정하는 칸은 아닙니다.');
add('stmb-sp-set-item-macro', '이 실행에 넣을 매크로 값입니다. 직접 인물명 등을 적거나 {{npc_1}} 같은 세트 매크로를 연결합니다. /sideprompt-macroset으로 실행할 때 실제 값을 전달할 수 있습니다.');

export function helpKey(control) {
    return (control.dataset.alHelpKey || control.id || control.name || (control.dataset.sideField ? 'side-'+control.dataset.sideField : '') ||
        ['stmb-sp-set-item-prompt','stmb-sp-set-item-label','stmb-sp-set-item-macro'].find(key=>control.classList?.contains(key)) || '')
        .replace(/^stmb-sp-(?:edit|new)-/, 'stmb-sp-')
        .replace(/^stmb-(pm|apm)-(?:edit|new)-/, 'stmb-$1-');
}
export function helpFor(control) {
    const key=helpKey(control);
    if(HELP[key])return HELP[key];
    if(/-ac-enabled$/.test(key))return '이 작업에 추가 참고 자료를 사용합니다. 새 대화뿐 아니라 선택한 자료도 AI 입력에 포함되므로 입력 토큰이 늘어날 수 있습니다.';

    if(/-target-select$/.test(key))return '결과를 저장할 대상 로어북을 선택합니다. 참고 자료로 읽을 책과 결과를 저장할 책은 다를 수 있으므로 이름을 확인하세요.';
    if(/-entry-settings-enabled$/.test(key))return '이번 클립에 기본값 대신 별도의 로어북 항목 설정을 사용합니다. 삽입 위치·순서가 해당 결과에 적용됩니다.';
    if(/-entry-(position|outlet-name|order-value|order-mode)$/.test(key))return HELP['stmb-profile-'+key.match(/-entry-(.+)$/)[1]] || HELP['order-mode'];
    if(/^stmb-consolidation-preview-content-/.test(key))return HELP['stmb-preview-content'];
    if(/^stmb-consolidation-action-/.test(key))return '이 통합 초안을 저장할지 제외할지 선택합니다. 원본과 비교해 인물·날짜·중요한 조건이 빠지지 않았는지 확인하세요.';
    if(/(?:search|filter)$/.test(key))return '현재 목록에서 이름이나 내용을 찾아 표시합니다. 검색어를 지워도 저장된 항목이 삭제되지는 않습니다.';
    if(/show-disabled$/.test(key))return '비활성 항목도 목록에 표시합니다. 목록에 보이게 하는 옵션이며, 항목을 다시 활성화하는 기능은 아닙니다.';
    return '';
}

add('relayEnabled', '선택 기능입니다. 아카이브 로어·릴레이 서버 플러그인과 릴레이 연결 유지를 모두 켜면 일반 1:1 Chat Completion 답변의 기억 선별 후 답변 생성을 서버에서 이어갑니다. 기본은 꺼짐이며, 키워드 발동·그룹·계속쓰기는 기존 화면 경로를 유지합니다. 최대 주입량의 자리를 먼저 확보하며 서버 접수가 끝난 뒤 화면을 떠날 수 있습니다. 검수와 채팅 저장은 복귀 후 이어집니다.');
add('selectionConcurrency', '기존 후보와 프롬프트를 유지한 채 AI 선별 묶음을 최대 2개씩 동시에 처리합니다. 결과는 원래 묶음 순서로 합칩니다. 기본 1이며 API 동시 요청 제한이 있으면 1을 사용하세요.');

add('reviewTokens', 'AI가 검토할 기억 원문 전체의 추정 토큰 상한입니다. 기본 8,000, 범위 1,000~64,000입니다. 검색된 구간과 앞뒤 문맥을 우선하며 모든 선별 묶음의 중복 문맥도 합산합니다. 낮추면 검토량은 줄지만 일부 기억이 빠질 수 있습니다. 최근 대화·지시문·JSON 표기는 제외하며 실제 모델 토큰 수와 다를 수 있습니다. 오류 재시도는 같은 원문을 다시 보낼 수 있습니다. 최종 주입 상한과 별도이며 일반 임베딩에는 적용되지 않습니다.');
