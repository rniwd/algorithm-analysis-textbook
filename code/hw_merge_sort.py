"""Mergesort: сравнения в худшем случае C(n) = n·log₂n − n + 1 при n = 2^k."""
import math
import random
import sys

from common import plot, print_table


def merge(b, c, a, st):
    """Слияние отсортированных B и C в A (Левитин, §5.1). st[0] — счётчик сравнений."""
    i = j = k = 0
    p, q = len(b), len(c)
    while i < p and j < q:
        st[0] += 1  # базовая операция: B[i] ≤ C[j]
        if b[i] <= c[j]:
            a[k] = b[i]
            i += 1
        else:
            a[k] = c[j]
            j += 1
        k += 1
    if i == p:
        a[k:] = c[j:]  # B кончился: дописываем остаток C
    else:
        a[k:] = b[i:]


def merge_sort(a, st, depth=1):
    """Сортирует a на месте. st = [сравнения, наибольшая глубина рекурсии]."""
    st[1] = max(st[1], depth)
    n = len(a)
    if n > 1:
        b = a[: n // 2]  # левая половина: ⌊n/2⌋ элементов
        c = a[n // 2:]  # правая половина: ⌈n/2⌉ элементов
        merge_sort(b, st, depth + 1)
        merge_sort(c, st, depth + 1)
        merge(b, c, a, st)


def worst_input(n):
    """Перестановка, на которой каждое слияние делает p + q − 1 сравнений."""
    if n <= 1:
        return list(range(n))
    # элементы чередуются: правая половина (она не меньше левой) получает 0-й, 2-й, 4-й…
    # по величине, левая — 1-й, 3-й…; тогда два самых больших лежат в разных половинах
    # и слияние сравнивает до самого конца
    left = [2 * x + 1 for x in worst_input(n // 2)]
    right = [2 * x for x in worst_input(n - n // 2)]
    return left + right


def main():
    random.seed(12345)
    ks = list(range(1, 11))
    worst, best, depth = [], [], []
    for k in ks:
        n = 2 ** k
        a = worst_input(n)
        st = [0, 0]
        merge_sort(a, st)
        assert a == sorted(a)
        worst.append((n, st[0], n * k - n + 1))
        depth.append((n, st[1], k + 1))
        a = list(range(n))  # уже отсортирован: каждое слияние делает p сравнений
        st = [0, 0]
        merge_sort(a, st)
        best.append((n, st[0], n * k // 2))
    ok = print_table("Mergesort, худший случай, n = 2^k: C(n) = n·log₂n − n + 1", worst)
    ok &= print_table("Mergesort, лучший случай (уже отсортирован), n = 2^k: C(n) = (n/2)·log₂n", best)
    ok &= print_table("Mergesort: глубина рекурсии = log₂n + 1", depth)

    rows = []
    ns = [3, 5, 7, 10, 100, 1000]
    for n in ns:
        a = worst_input(n)
        st = [0, 0]
        merge_sort(a, st)
        assert a == sorted(a)
        m = math.ceil(math.log2(n))
        rows.append((n, st[0], n * m - 2 ** m + 1))
    ok &= print_table("Mergesort, худший случай, любое n: C(n) = n·⌈log₂n⌉ − 2^⌈log₂n⌉ + 1", rows)

    for n in (100, 1000):
        a = random.sample(range(10 * n), n)
        ref = sorted(a)
        st = [0, 0]
        merge_sort(a, st)
        assert a == ref
        print(f"Случайный массив n = {n}: сравнений {st[0]}")
    a = [8, 3, 2, 9, 7, 1, 5, 4]
    st = [0, 0]
    merge_sort(a, st)
    print(f"\nПример Левитина: 8 3 2 9 7 1 5 4 → {' '.join(map(str, a))}, сравнений: {st[0]}")
    print("Результат каждой сортировки проверен: массив упорядочен.")

    ns2 = [2 ** k for k in ks]
    fx = list(range(2, 1025, 4))
    plot(ns2, [r[1] for r in worst], fx, [n * math.log2(n) - n + 1 for n in fx],
         "Сортировка слиянием: число сравнений", "n", "сравнения C(n)", "hw-merge-sort",
         extra_series=[(ns2, [r[1] for r in best], "лучший (уже отсортирован)",
                        {"linestyle": "none", "marker": "^", "markersize": 4, "color": "#2e9e6a"})])
    if not ok:
        sys.exit(1)


if __name__ == "__main__":
    main()
