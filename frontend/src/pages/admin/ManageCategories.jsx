import { useEffect, useState } from 'react';
import { Edit3, FolderTree, Plus, Trash2, X } from 'lucide-react';
import Button from '../../components/common/Button';
import ConfirmModal from '../../components/common/ConfirmModal';
import EmptyState from '../../components/common/EmptyState';
import Loader from '../../components/common/Loader';
import StatusBadge from '../../components/common/StatusBadge';
import { useToast } from '../../hooks/useToast';
import { categoryAPI } from '../../services/api';
import { getApiErrorMessage } from '../../utils/formatters';

export default function ManageCategories() {
  const { showToast } = useToast();
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalData, setModalData] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deletingTarget, setDeletingTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    categoryAPI
      .list()
      .then(({ data }) => {
        if (active) setCategories(data.categories || []);
      })
      .catch(() => {
        if (active) showToast('Failed to load categories.', 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [reloadTick, showToast]);

  const loadCategories = () => setReloadTick((t) => t + 1);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!modalData.name.trim() || modalData.name.trim().length < 2) {
      showToast('Category name must be at least 2 characters.', 'error');
      return;
    }
    setSaving(true);
    try {
      if (modalData._id) {
        await categoryAPI.update(modalData._id, {
          name: modalData.name,
          description: modalData.description,
          isActive: modalData.isActive,
        });
        showToast('Category updated.', 'success');
      } else {
        await categoryAPI.create({
          name: modalData.name,
          description: modalData.description,
          isActive: modalData.isActive,
        });
        showToast('Category created.', 'success');
      }
      setModalData(null);
      loadCategories();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Unable to save category.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingTarget) return;
    setDeleting(true);
    try {
      await categoryAPI.remove(deletingTarget._id);
      showToast('Category deleted.', 'success');
      setDeletingTarget(null);
      loadCategories();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Unable to delete category.'), 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Manage Categories</h1>
          <p className="page-subtitle">
            Organize bookstore genres and subjects. Categories with books cannot be deleted.
          </p>
        </div>
        <Button
          size="sm"
          onClick={() => setModalData({ name: '', description: '', isActive: true })}
        >
          <Plus size={15} />
          Add Category
        </Button>
      </div>

      {loading ? (
        <Loader label="Loading categories..." />
      ) : categories.length === 0 ? (
        <EmptyState
          icon={FolderTree}
          title="No categories yet"
          description="Create your first book category to organize the catalogue."
          actionLabel="Add Category"
          onAction={() => setModalData({ name: '', description: '', isActive: true })}
        />
      ) : (
        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Slug</th>
                <th>Description</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {categories.map((cat) => (
                <tr key={cat._id}>
                  <td style={{ fontWeight: 600 }}>{cat.name}</td>
                  <td>
                    <code>{cat.slug}</code>
                  </td>
                  <td>{cat.description || '—'}</td>
                  <td>
                    <StatusBadge label={cat.isActive ? 'Active' : 'Inactive'} />
                  </td>
                  <td>
                    <div className="table-actions-cell">
                      <Button size="sm" variant="outline" onClick={() => setModalData({ ...cat })}>
                        <Edit3 size={14} />
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setDeletingTarget(cat)}
                      >
                        <Trash2 size={14} />
                        Delete
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {modalData && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-panel" style={{ maxWidth: '460px' }}>
            <div className="modal-header">
              <h2 className="modal-title">{modalData._id ? 'Edit Category' : 'New Category'}</h2>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setModalData(null)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSave}>
              <div className="modal-body">
                <div className="form-group">
                  <label htmlFor="cat-name" className="form-label form-label-required">
                    Category Name
                  </label>
                  <input
                    id="cat-name"
                    className="form-input"
                    value={modalData.name}
                    onChange={(e) => setModalData((p) => ({ ...p, name: e.target.value }))}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="cat-desc" className="form-label">
                    Description
                  </label>
                  <textarea
                    id="cat-desc"
                    className="form-textarea"
                    value={modalData.description || ''}
                    onChange={(e) => setModalData((p) => ({ ...p, description: e.target.value }))}
                  />
                </div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.9rem' }}>
                  <input
                    type="checkbox"
                    checked={modalData.isActive}
                    onChange={(e) => setModalData((p) => ({ ...p, isActive: e.target.checked }))}
                  />
                  <span>Active on Storefront</span>
                </label>
              </div>
              <div className="modal-footer">
                <Button type="button" variant="secondary" onClick={() => setModalData(null)}>
                  Cancel
                </Button>
                <Button type="submit" loading={saving}>
                  Save Category
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(deletingTarget)}
        title="Delete Category"
        message={deletingTarget ? `Delete category "${deletingTarget.name}"?` : ''}
        confirmLabel="Delete"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeletingTarget(null)}
      />
    </div>
  );
}
