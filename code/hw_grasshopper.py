"""Кузнечик на лестнице: стартует со ступеньки 0, прыгает на 1 или на 2 ступеньки вверх.
Число способов дойти до ступеньки n: W(n) = W(n−1) + W(n−2), W(0) = W(1) = 1, то есть W(n) = F(n+1).
Наименьшее число прыжков: ⌈n/2⌉."""
import math
import sys

from common import plot, print_table


def all_paths(n):
    """Все последовательности прыжков (1 и 2) с суммой n — полный перебор рекурсией."""
    if n == 0:
        return [[]]
    paths = [[1] + p for p in all_paths(n - 1)]
    if n >= 2:
        paths += [[2] + p for p in all_paths(n - 2)]
    return paths


def ways(n):
    """W(n) циклом: каждая ступенька = сумма двух предыдущих. Θ(n) сложений."""
    a, b = 1, 1  # W(0), W(1)
    for _ in range(n - 1):
        a, b = b, a + b
    return b if n >= 1 else a


def min_jumps(n):
    """J(n) = 1 + min(J(n−1), J(n−2)), J(0) = 0, J(1) = 1 — динамическое программирование."""
    j = [0, 1]
    for k in range(2, n + 1):
        j.append(1 + min(j[k - 1], j[k - 2]))
    return j[n]


def binet(n):
    phi, psi = (1 + 5 ** 0.5) / 2, (1 - 5 ** 0.5) / 2
    return round((phi ** (n + 1) - psi ** (n + 1)) / 5 ** 0.5)


def naive_calls(n):
    """Сколько вызовов делает наивная рекурсия W(n) = W(n−1) + W(n−2)."""
    if n <= 1:
        return 1
    return 1 + naive_calls(n - 1) + naive_calls(n - 2)


def main():
    ns = list(range(0, 21))
    r_ways, r_fib, r_binet, r_comb, r_min, r_opt = [], [], [], [], [], []
    for n in ns:
        paths = all_paths(n)
        r_ways.append((n, len(paths), ways(n)))
        r_binet.append((n, len(paths), binet(n)))
        r_comb.append((n, len(paths), sum(math.comb(n - k, k) for k in range(n // 2 + 1))))
        best = min(len(p) for p in paths)
        r_min.append((n, best, (n + 1) // 2))
        r_opt.append((n, sum(1 for p in paths if len(p) == best), 1 if n % 2 == 0 else (n + 1) // 2))
        r_fib.append((n, min_jumps(n), (n + 1) // 2))
    ok = print_table("Число способов: перебор всех путей против W(n) = W(n−1) + W(n−2)", r_ways)
    ok &= print_table("Число способов против формулы Бине (φ^(n+1) − ψ^(n+1))/√5", r_binet)
    ok &= print_table("Число способов против суммы C(n−k, k) по числу k прыжков на 2", r_comb)
    ok &= print_table("Наименьшее число прыжков: перебор против ⌈n/2⌉", r_min)
    ok &= print_table("Наименьшее число прыжков: J(n) = 1 + min(J(n−1), J(n−2)) против ⌈n/2⌉", r_fib)
    ok &= print_table("Сколько путей с наименьшим числом прыжков: 1 при чётном n, (n+1)/2 при нечётном", r_opt)

    print("\nВсе пути до ступеньки 5:")
    for p in sorted(all_paths(5), key=lambda p: (len(p), [-x for x in p])):
        print(" ", " + ".join(map(str, p)), f"— прыжков: {len(p)}")
    print(f"Старт со ступеньки 1, цель 5 (это 4 ступеньки): {ways(4)} способов, наименьшее число прыжков {min_jumps(4)}")

    calls = [(n, naive_calls(n), 2 * ways(n) - 1) for n in range(0, 21, 2)]
    ok &= print_table("Наивная рекурсия: вызовов 2·W(n) − 1 — растёт как φ^n", calls)

    plot([c[0] for c in calls], [c[1] for c in calls], None, None,
         "Кузнечик: вызовы наивной рекурсии против цикла", "n", "операции", "hw-grasshopper",
         logy=True, extra_series=[(list(range(0, 21)), [max(n - 1, 1) for n in range(0, 21)],
                                   "цикл: n − 1 сложений", {"linestyle": "--"})])
    if not ok:
        sys.exit(1)


if __name__ == "__main__":
    main()
