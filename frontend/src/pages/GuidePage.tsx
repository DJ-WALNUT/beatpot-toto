import { Link } from 'react-router'

import Panel from '../components/Panel'
import { formatNumber } from '../lib/format'
import { useConfig } from '../lib/matches'
import styles from './GuidePage.module.css'

export default function GuidePage() {
  const config = useConfig().data
  const min = formatNumber(config?.min_stake ?? 100)
  const max = formatNumber(config?.max_stake ?? 5000)
  const step = formatNumber(config?.stake_step ?? 100)
  const offset = config?.close_offset_minutes ?? 0
  const closes = offset > 0 ? `경기 시작 ${offset}분 전에` : '경기 시작 시각에'

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1>베팅 가이드</h1>
        <p>BEATOTOPOT(비토토팟)은 BPL 경기에 가상 포인트를 거는 우리끼리의 토토예요. 진짜 돈은 쓰지 않아요.</p>
      </header>

      <Panel title="베팅 종류">
        <dl className={styles.terms}>
          <div><dt>팀 승리</dt><dd>그 경기(한 기종)에서 어느 팀이 이길지, 또는 무승부일지 맞혀요.</dd></div>
          <div><dt>단승</dt><dd>1st, 2nd, 3rd… 매치 하나의 승부를 맞혀요.</dd></div>
          <div><dt>연승식</dt><dd>그 경기의 모든 매치 결과를 순서대로 맞혀요. 전부 맞아야 적중이라 배당이 커요.</dd></div>
        </dl>
        <p>베팅은 공식 사이트에 대진이 올라오면 열리고, {closes} 닫혀요. 마감 전에는 건 티켓을 취소하거나 금액을 바꿀 수 있어요. 금액을 바꾸면 차액만 잔고에서 빠지거나 돌아와요.</p>
      </Panel>

      <Panel title="승패 판정">
        <p>점수는 BEMANI PRO LEAGUE 공식 규칙을 따라요.</p>
        <ul>
          <li><b>매치</b>: 그 매치에서 얻은 포인트 합계가 많은 쪽이 이겨요. 같으면 무승부예요. 단승과 연승식은 이 결과로 판정해요.</li>
          <li><b>경기</b>: 공식 승패를 따라요. 팀 승리는 이 결과로 판정해요.</li>
          <li>진행되지 않은 매치의 단승은 환불돼요.</li>
          <li>연승식은 매치 하나라도 진행되지 않거나 매치 수가 줄면 전액 환불돼요. 매치가 늘어나면 처음 정해진 매치까지만으로 판정해요.</li>
        </ul>
      </Panel>

      <Panel title="배당">
        <p>
          배당은 BPL Predict 사이트에 모인 베팅 비율과 우리 그룹의 베팅 비율을 섞어서 정해요. 우리 쪽 베팅이 많아질수록
          우리 비율이 더 크게 반영되지만, 일정 비율 이상은 넘지 않아서 몇 명이 몰아 걸어도 배당이 터무니없이 튀지 않아요.
        </p>
        <ul>
          <li><b>예상 배당</b>: 베팅이 열려 있는 동안 보이는 숫자예요. 15초마다 새로 확인하고, 누가 걸거나 BPL Predict 쪽이 바뀌면 숫자판이 넘어가요.</li>
          <li><b>확정 배당</b>: 마감 순간에 고정된 배당이에요. 같은 선택지에 건 사람은 모두 이 배당으로 정산돼요.</li>
        </ul>
      </Panel>

      <Panel title="지급">
        <p>맞히면 <b>건 포인트 × 확정 배당</b>을 받아요. 소수점 아래는 버려요. 틀리면 건 포인트는 돌아오지 않아요.</p>
        <p className={styles.example}>예) 1,000pt를 ×2.29에 걸어 맞히면 2,290pt를 받아요.</p>
      </Panel>

      <Panel title="베팅 금액">
        <p>한 번에 {min}pt부터 {max}pt까지, {step}pt 단위로 걸 수 있어요. 슬립은 500pt로 열리고, 잔고가 그보다 적으면 걸 수 있는 만큼으로 열려요.</p>
        <p>금액을 정했으면 슬립 아래 티켓의 금색 끝을 옆으로 당겨 뜯거나 &lsquo;티켓 뽑기&rsquo;를 누르세요. 끝이 떨어져 나가면 베팅이 들어가요. 덜 당기고 놓으면 제자리로 돌아와요.</p>
      </Panel>

      <Panel title="포인트 보충">
        <p>
          새 회차 베팅이 열릴 때 잔고가 기준보다 적으면 정해진 금액까지 채워줘요. 다만 보충받은 포인트는 &ldquo;빌린 포인트&rdquo;로
          기록돼서, 랭킹을 매길 때는 그만큼 빼고 계산해요.
        </p>
      </Panel>

      <Panel title="랭킹">
        <p>세 가지를 각각 줄 세운 뒤, 그 순위에 가중치를 곱해 합쳐요. 합이 작을수록 위이고, 동점이면 조정 포인트가 많은 쪽이 위예요. 가중치는 관리자가 정해요.</p>
        <ul>
          <li><b>조정 포인트</b>: 지금 잔고에서 보충받은 포인트를 뺀 값</li>
          <li><b>회수율</b>: 정산된 베팅에서 돌려받은 포인트 ÷ 건 포인트</li>
          <li><b>적중</b>: 맞힌 베팅 수</li>
        </ul>
        <p>정규 시즌이 끝나면 중간 순위를, 결승이 끝나면 최종 순위를 발표해요. 발표한 순위는 <Link to="/ranking">랭킹</Link>에서 계속 볼 수 있어요.</p>
      </Panel>

      <Panel title="순위 예상">
        <p>
          홈의 순위 예상(정규 1위, 통과 4팀)과 연승식 인기는 BPL Predict 사이트의 배당과 인기를 그대로 보여주는 참고 정보예요.
          이 앱에서는 순위 예상에 포인트를 걸 수 없어요.
        </p>
      </Panel>
    </div>
  )
}
