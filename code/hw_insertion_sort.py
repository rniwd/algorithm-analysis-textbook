"""InsertionSort: сравнения в худшем случае n(n−1)/2, в лучшем n − 1, в среднем ≈ n²/4."""
import random
import sys

from common import plot, print_table


def insertion_sort(a):
    """Сортирует a на месте по псевдокоду Левитина (§4.1). Возвращает число сравнений A[j] > v."""
    comparisons = 0
    for i in range(1, len(a)):
        v = a[i]
        j = i - 1
        while j >= 0:
            comparisons += 1  # базовая операция: A[j] > v
            if a[j] <= v:
                break
            a[j + 1] = a[j]  # сдвигаем больший элемент вправо
            j -= 1
        a[j + 1] = v
    return comparisons


def main():
    random.seed(12345)
    ns = [2, 5, 10, 20, 50, 100, 200, 400]
    worst, best, avg = [], [], []
    for n in ns:
        a = list(range(n, 0, -1))  # худший вход: по убыванию
        c = insertion_sort(a)
        assert a == sorted(a)
        worst.append((n, c, n * (n - 1) // 2))
        a = list(range(n))  # лучший вход: уже отсортирован
        best.append((n, insertion_sort(a), n - 1))
        trials = 200
        total = 0
        for _ in range(trials):
            a = random.sample(range(10 * n), n)
            ref = sorted(a)
            total += insertion_sort(a)
            assert a == ref, "массив не отсортирован"
        # точное среднее для случайной перестановки: n(n−1)/4 + (n − 1) − (H_n − 1)
        h = sum(1 / k for k in range(1, n + 1))
        avg.append((n, total / trials, n * (n - 1) / 4 + (n - 1) - (h - 1)))
    ok = print_table("InsertionSort, худший случай (массив по убыванию): C(n) = n(n−1)/2", worst)
    ok &= print_table("InsertionSort, лучший случай (массив уже отсортирован): C(n) = n − 1", best)
    ok &= print_table("InsertionSort, средний случай (200 случайных массивов): ≈ n(n−1)/4 + n − H_n",
                      avg, tol=0.08, decimals=1)
    a = [89, 45, 68, 90, 29, 34, 17]
    c = insertion_sort(a)
    print(f"\nПример Левитина: 89 45 68 90 29 34 17 → {' '.join(map(str, a))}, сравнений: {c}")
    print("Результат каждой сортировки проверен: массив упорядочен.")

    fx = list(range(2, 401, 2))
    plot(ns, [r[1] for r in worst], fx, [n * (n - 1) / 2 for n in fx],
         "Сортировка вставками: число сравнений", "n", "сравнения C(n)", "hw-insertion-sort",
         extra_series=[(ns, [r[1] for r in avg], "средний (случайный массив)",
                        {"linestyle": "none", "marker": "s", "markersize": 4}),
                       (ns, [r[1] for r in best], "лучший (уже отсортирован)",
                        {"linestyle": "none", "marker": "^", "markersize": 4, "color": "#2e9e6a"})])
    if not ok:
        sys.exit(1)


if __name__ == "__main__":
    main()
