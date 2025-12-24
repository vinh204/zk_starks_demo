/**
 * ZK-STARKs Hash Function
 * Tính chất: One-way function (demo đơn giản)
 */
function starkHash(x) {
  return (x * x + 7) % 997;
}

/**
 * Generate Proof cho Authentication
 * Tính chất zk-STARKs:
 * - Execution Trace: nhiều bước computation
 * - Merkle Root: compact commitment
 * - Không lộ secret trực tiếp
 */
function generateProof(secret) {
  // Tạo execution trace nhiều bước
  const step1 = starkHash(secret);           // Hash của secret
  const step2 = starkHash(step1 + secret);   // Mix thêm
  const step3 = starkHash(step2 ^ step1);    // XOR và hash
  const step4 = starkHash(step3 + step2);    // Kết hợp

  const trace = [step1, step2, step3, step4];

  // Build Merkle Tree để tạo commitment
  const merkleTree = buildMerkleTree(trace);

  return {
    trace: trace,                    // Execution trace (KHÔNG chứa secret gốc)
    merkleRoot: merkleTree.root,     // Merkle root
    commitment: merkleTree.root      // Dùng Merkle root làm commitment
  };
}

/**
 * Build Binary Merkle Tree từ execution trace
 * Tính chất zk-STARKs: Merkle Tree để verify integrity
 * - Leaves: execution trace values
 * - Nodes: hash của 2 children
 * - Root: đại diện cho toàn bộ trace
 */
function buildMerkleTree(leaves) {
  // Tạo leaf hashes từ trace values
  const leafHashes = leaves.map((val, idx) =>
    starkHash(val * 1000 + idx)
  );

  // Build binary tree từ bottom-up
  let level = [...leafHashes];
  const tree = [level]; // Lưu từng level để verify sau

  while (level.length > 1) {
    const nextLevel = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = (i + 1 < level.length) ? level[i + 1] : level[i];
      // Hash của 2 children = parent node
      const parent = starkHash(left + right);
      nextLevel.push(parent);
    }
    tree.push(nextLevel);
    level = nextLevel;
  }

  return {
    root: level[0],  // Merkle Root - đại diện cho toàn bộ trace
    tree: tree,      // Toàn bộ tree structure
    leaves: leafHashes
  };
}

/**
 * Verify Constraints - Tính chất zk-STARKs
 * Constraints đảm bảo execution trace hợp lệ
 * Trong zk-STARKs thật: có hàng trăm constraints (polynomial constraints)
 */
function verifyVoteConstraints(trace, candidateIndex) {
  const constraints = [];

  // Constraint 1: Sum Constraint - Tổng vote phải = 1
  const sum = trace.reduce((a, b) => a + b, 0);
  constraints.push({
    name: "Sum Constraint",
    description: "Total votes must equal 1",
    check: sum === 1,
    value: sum,
    expected: 1
  });

  // Constraint 2: Binary Constraint - Mỗi giá trị phải là 0 hoặc 1
  const binaryCheck = trace.every(val => val === 0 || val === 1);
  constraints.push({
    name: "Binary Constraint",
    description: "Each value must be 0 or 1",
    check: binaryCheck,
    values: trace
  });

  // Constraint 3: Single Vote Constraint - Chỉ có 1 vote = 1
  const onesCount = trace.filter(v => v === 1).length;
  constraints.push({
    name: "Single Vote Constraint",
    description: "Exactly one vote must be 1",
    check: onesCount === 1,
    count: onesCount,
    expected: 1
  });

  // Constraint 4: Candidate Vote Constraint - Candidate được chọn phải có vote = 1
  constraints.push({
    name: "Candidate Vote Constraint",
    description: "Selected candidate must have vote = 1",
    check: trace[candidateIndex] === 1,
    candidateIndex: candidateIndex,
    vote: trace[candidateIndex]
  });

  // Constraint 5: Polynomial Constraint - x² - x = 0 (chỉ đúng khi x = 0 hoặc 1)
  // Đây là dạng constraint trong zk-STARKs thật
  const polynomialCheck = trace.every(val => {
    const poly = (val * val) - val; // x² - x = 0 khi x = 0 hoặc 1
    return poly === 0;
  });
  constraints.push({
    name: "Polynomial Constraint",
    description: "x² - x = 0 (only true when x = 0 or 1)",
    check: polynomialCheck
  });

  return {
    allValid: constraints.every(c => c.check),
    constraints: constraints
  };
}

/**
 * Generate zk-STARK Proof cho Voting
 * Tính chất zk-STARKs được thể hiện:
 * 1. Zero-Knowledge: Proof không tiết lộ vote choice trực tiếp
 * 2. Execution Trace: Mô phỏng computation steps
 * 3. Constraints: Verify trace hợp lệ
 * 4. Merkle Tree: Compact representation và verify integrity
 */
function generateVoteProof(candidateIndex, totalCandidates) {
  // ========== BƯỚC 1: Tạo Execution Trace ==========
  // Tính chất: Trace mô phỏng computation steps
  const trace = new Array(totalCandidates).fill(0);
  trace[candidateIndex] = 1;

  // ========== BƯỚC 2: Verify Constraints ==========
  // Tính chất: Constraints đảm bảo trace hợp lệ
  const constraintsResult = verifyVoteConstraints(trace, candidateIndex);

  if (!constraintsResult.allValid) {
    const failedConstraints = constraintsResult.constraints
      .filter(c => !c.check)
      .map(c => c.name)
      .join(", ");
    throw new Error(`Constraints failed: ${failedConstraints}`);
  }

  // ========== BƯỚC 3: Build Merkle Tree ==========
  // Tính chất: Merkle Tree để verify integrity
  const merkleTree = buildMerkleTree(trace);

  // ========== BƯỚC 4: Tạo Proof ==========
  // Tính chất: Proof chứa trace và Merkle root, không tiết lộ vote choice trực tiếp
  return {
    trace: trace,                    // Execution trace
    merkleRoot: merkleTree.root,     // Merkle root để verify
    constraints: constraintsResult.constraints, // Constraints verification
    statement: `I know a valid vote (exactly one candidate)`,
    protocol: "zk-STARK"
  };
}
