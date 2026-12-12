/**
 * 各列按竖式从左到右对齐，传入尚未加进位的和、差或积。null 表示该列没有
 * 操作数。进位记在接收它的列，最高位外新增的数字直接写进答案。
 */
export function incomingCarries(columns: (number | null)[]): (number | null)[] {
  const marks = Array<number | null>(columns.length).fill(null)
  let carry = 0
  for (let col = columns.length - 1; col > 0; col--) {
    const value = columns[col]
    if (value === null || columns[col - 1] === null) {
      carry = 0
      continue
    }
    // 差为负时向左借 1，下一列要减 1，格内只填数字。
    carry = Math.floor((value + carry) / 10)
    marks[col - 1] = Math.abs(carry)
  }
  return marks
}
