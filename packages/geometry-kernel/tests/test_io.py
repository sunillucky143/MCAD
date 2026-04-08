"""Tests for M0.2.9, M0.2.10 — STEP export/import"""
import os
import tempfile
import pytest
from src.geometry_kernel import GeometryKernel


@pytest.fixture
def kernel():
    k = GeometryKernel()
    yield k
    k.clear()


class TestStepExport:
    """M0.2.9 — exportStep(shape)"""

    def test_export_creates_file(self, kernel):
        handle = kernel.create_box(10, 20, 30)
        with tempfile.NamedTemporaryFile(suffix=".step", delete=False) as f:
            path = f.name
        try:
            kernel.export_step(handle, path)
            assert os.path.exists(path)
            assert os.path.getsize(path) > 0
        finally:
            os.unlink(path)

    def test_export_reimport_matches(self, kernel):
        handle = kernel.create_box(10, 20, 30)
        original_vol = kernel.get_mass_properties(handle)["volume"]

        with tempfile.NamedTemporaryFile(suffix=".step", delete=False) as f:
            path = f.name
        try:
            kernel.export_step(handle, path)
            reimported = kernel.import_step(path)
            reimported_vol = kernel.get_mass_properties(reimported)["volume"]
            assert abs(reimported_vol - original_vol) < 1.0
        finally:
            os.unlink(path)


class TestStepImport:
    """M0.2.10 — importStep(data)"""

    def test_import_invalid_file_raises(self, kernel):
        with tempfile.NamedTemporaryFile(suffix=".step", delete=False, mode="w") as f:
            f.write("not a step file")
            path = f.name
        try:
            with pytest.raises(RuntimeError):
                kernel.import_step(path)
        finally:
            os.unlink(path)
